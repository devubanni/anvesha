import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { abuseDetectionService } from "../services/providers.js";
import {
  decryptSensitiveValue,
  encryptSensitiveValue,
} from "../utils/crypto.js";
import { ApiError, invariant } from "../utils/errors.js";
import { success } from "../utils/responses.js";

export const safetyRouter = Router();
safetyRouter.use(requireAuth);

safetyRouter.get(
  "/emergency-contact",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const contact = await prisma.emergencyContact.findUnique({
        where: { userId: request.auth!.userId },
        select: { name: true, phoneCiphertext: true },
      });
      success(response, {
        contact: contact
          ? {
              name: contact.name,
              phone: decryptSensitiveValue(contact.phoneCiphertext),
            }
          : null,
      });
    } catch (error) {
      next(error);
    }
  },
);

safetyRouter.put(
  "/emergency-contact",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const input = z
        .object({
          name: z.string().trim().min(2).max(100),
          phone: z.string().trim().min(7).max(30),
        })
        .parse(request.body);
      const contact = await prisma.emergencyContact.upsert({
        where: { userId: request.auth!.userId },
        create: {
          userId: request.auth!.userId,
          name: input.name,
          phoneCiphertext: encryptSensitiveValue(input.phone),
        },
        update: {
          name: input.name,
          phoneCiphertext: encryptSensitiveValue(input.phone),
        },
        select: { name: true, updatedAt: true },
      });
      success(response, { contact });
    } catch (error) {
      next(error);
    }
  },
);

safetyRouter.delete(
  "/emergency-contact",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const deleted = await prisma.emergencyContact.deleteMany({
        where: { userId: request.auth!.userId },
      });
      success(response, { deleted: deleted.count > 0 });
    } catch (error) {
      next(error);
    }
  },
);

safetyRouter.post(
  "/reports",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const input = z
        .object({
          subjectUserId: z.string().uuid().optional(),
          activityId: z.string().uuid().optional(),
          reason: z.enum([
            "UNSAFE_ACTIVITY",
            "HARASSMENT",
            "FRAUD",
            "PROHIBITED_CONTENT",
            "PAYMENT_DISPUTE",
            "OTHER",
          ]),
          details: z.string().trim().max(2000).optional(),
        })
        .refine((value) => Boolean(value.subjectUserId || value.activityId), {
          message: "Select a user or activity to report.",
        })
        .parse(request.body);
      invariant(
        input.subjectUserId !== request.auth!.userId,
        400,
        "INVALID_REPORT_TARGET",
        "You cannot report your own account.",
      );
      const [subject, activity] = await Promise.all([
        input.subjectUserId
          ? prisma.user.findUnique({
              where: { id: input.subjectUserId },
              select: { id: true },
            })
          : null,
        input.activityId
          ? prisma.activity.findUnique({
              where: { id: input.activityId },
              select: { id: true },
            })
          : null,
      ]);
      if (input.subjectUserId && !subject)
        throw new ApiError(
          404,
          "USER_NOT_FOUND",
          "The reported user was not found.",
        );
      if (input.activityId && !activity)
        throw new ApiError(
          404,
          "ACTIVITY_NOT_FOUND",
          "The reported activity was not found.",
        );
      const previousReports = input.subjectUserId
        ? await prisma.report.count({
            where: {
              subjectUserId: input.subjectUserId,
              createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) },
              status: { in: ["OPEN", "UNDER_REVIEW"] },
            },
          })
        : 0;
      const abuseReview = abuseDetectionService.reviewSignals({
        reportsLastHour: previousReports,
      });
      const report = await prisma.$transaction(async (tx) => {
        const created = await tx.report.create({
          data: {
            reporterId: request.auth!.userId,
            subjectUserId: input.subjectUserId,
            activityId: input.activityId,
            reason: input.reason,
            details: input.details,
            ...(abuseReview.needsReview ? { status: "UNDER_REVIEW" } : {}),
          },
          select: { id: true, status: true, createdAt: true },
        });
        await tx.auditLog.create({
          data: {
            actorId: request.auth!.userId,
            action: "SAFETY_REPORT_CREATED",
            targetType: "REPORT",
            targetId: created.id,
            metadata: {
              reason: input.reason,
              suspiciousActivityFlagged: abuseReview.needsReview,
              signals: abuseReview.signals,
            },
          },
        });
        return created;
      });
      success(response, { report }, 201);
    } catch (error) {
      next(error);
    }
  },
);

safetyRouter.post(
  "/users/:userId/block",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { userId } = z
        .object({ userId: z.string().uuid() })
        .parse(request.params);
      invariant(
        userId !== request.auth!.userId,
        400,
        "INVALID_BLOCK_TARGET",
        "You cannot block your own account.",
      );
      const subject = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!subject)
        throw new ApiError(
          404,
          "USER_NOT_FOUND",
          "The user could not be found.",
        );
      const block = await prisma.$transaction(async (tx) => {
        const created = await tx.block.upsert({
          where: {
            blockerId_blockedId: {
              blockerId: request.auth!.userId,
              blockedId: userId,
            },
          },
          create: { blockerId: request.auth!.userId, blockedId: userId },
          update: {},
          select: { id: true, blockedId: true, createdAt: true },
        });
        await tx.auditLog.create({
          data: {
            actorId: request.auth!.userId,
            action: "USER_BLOCKED",
            targetType: "USER",
            targetId: userId,
            metadata: {},
          },
        });
        return created;
      });
      success(response, { block }, 201);
    } catch (error) {
      next(error);
    }
  },
);
