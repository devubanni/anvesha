import express from "express";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { ApiError } from "../utils/errors.js";
import { success } from "../utils/responses.js";
import { encryptSensitiveValue } from "../utils/crypto.js";

export const verificationRouter = Router();
verificationRouter.use(requireAuth);

const imageUpload = express.raw({
  type: ["image/jpeg", "image/png", "image/webp"],
  limit: "3mb",
});

verificationRouter.post(
  "/documents/:kind",
  imageUpload,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { kind } = z
        .object({ kind: z.enum(["government-proof", "selfie"]) })
        .parse(request.params);
      const mimeType = request.headers["content-type"]?.split(";")[0];
      if (
        !Buffer.isBuffer(request.body) ||
        !isSupportedImage(request.body, mimeType)
      ) {
        throw new ApiError(
          415,
          "UNSUPPORTED_IMAGE",
          "Upload a valid JPEG, PNG, or WebP image no larger than 3 MB.",
        );
      }

      const current = await prisma.identityVerification.findUnique({
        where: { userId: request.auth!.userId },
        select: {
          id: true,
          status: true,
          governmentProofCiphertext: true,
          selfieCiphertext: true,
        },
      });
      if (current?.status === "PENDING" || current?.status === "VERIFIED") {
        throw new ApiError(
          409,
          "VERIFICATION_ALREADY_SUBMITTED",
          "Your verification is already submitted or approved.",
        );
      }

      const encryptedDocument = encryptSensitiveValue(
        request.body.toString("base64"),
      );
      const documentData =
        kind === "government-proof"
          ? {
              governmentProofCiphertext: encryptedDocument,
              governmentProofMimeType: mimeType,
            }
          : {
              selfieCiphertext: encryptedDocument,
              selfieMimeType: mimeType,
            };
      const hasOtherDocument =
        kind === "government-proof"
          ? Boolean(current?.selfieCiphertext)
          : Boolean(current?.governmentProofCiphertext);
      const readyForReview = hasOtherDocument;
      const adminIds = readyForReview
        ? await prisma.user.findMany({
            where: { role: "ADMIN", status: { not: "SUSPENDED" } },
            select: { id: true },
          })
        : [];

      const result = await prisma.$transaction(async (tx) => {
        const verification = await tx.identityVerification.upsert({
          where: { userId: request.auth!.userId },
          create: {
            userId: request.auth!.userId,
            provider: "admin-review",
            status: readyForReview ? "PENDING" : "IN_PROGRESS",
            ...documentData,
          },
          update: {
            provider: "admin-review",
            providerRef: null,
            status: readyForReview ? "PENDING" : "IN_PROGRESS",
            verifiedAt: null,
            reviewReason: null,
            ...documentData,
          },
          select: { id: true, status: true },
        });

        if (readyForReview) {
          await tx.user.update({
            where: { id: request.auth!.userId },
            data: { status: "IDENTITY_VERIFICATION_PENDING" },
          });
          await tx.verificationAttempt.create({
            data: {
              identityVerificationId: verification.id,
              stage: "DOCUMENT_REVIEW_SUBMITTED",
              status: "PENDING",
            },
          });
          await tx.notification.createMany({
            data: adminIds.map(({ id }) => ({
              userId: id,
              type: "IDENTITY_REVIEW_SUBMITTED",
              payload: { userId: request.auth!.userId },
              readAt: null,
            })),
          });
        }
        await tx.auditLog.create({
          data: {
            actorId: request.auth!.userId,
            action: readyForReview
              ? "IDENTITY_DOCUMENTS_SUBMITTED"
              : "IDENTITY_DOCUMENT_UPLOADED",
            targetType: "IDENTITY_VERIFICATION",
            targetId: verification.id,
            metadata: { document: kind },
          },
        });
        return verification;
      });

      success(response, {
        status: result.status,
        submitted: result.status === "PENDING",
        notice:
          result.status === "PENDING"
            ? "Both images were submitted securely for administrator review."
            : "Image saved securely. Upload the other required image to submit for review.",
      });
    } catch (error) {
      next(error);
    }
  },
);

verificationRouter.get(
  "/status",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const result = await prisma.identityVerification.findUnique({
        where: { userId: request.auth!.userId },
        select: {
          status: true,
          provider: true,
          verifiedAt: true,
          expiresAt: true,
          reviewReason: true,
        },
      });
      success(response, {
        verification: result ?? {
          status: "NOT_STARTED",
          provider: "admin-review",
          verifiedAt: null,
          expiresAt: null,
          reviewReason: null,
        },
        mode: "ADMIN_REVIEW",
      });
    } catch (error) {
      next(error);
    }
  },
);

function isSupportedImage(
  buffer: Buffer,
  mimeType: string | undefined,
): boolean {
  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (mimeType === "image/png") {
    return buffer
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }
  return false;
}
