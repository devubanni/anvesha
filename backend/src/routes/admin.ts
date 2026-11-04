import { Router } from "express";
import { ActivityStatus, Prisma, ReportStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/database.js";
import {
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import { ApiError } from "../utils/errors.js";
import { success } from "../utils/responses.js";
import { decryptSensitiveValue } from "../utils/crypto.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const includeNonDeletedUser: Prisma.UserWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};
const includeNonDeletedActivity: Prisma.ActivityWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};
const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const actionSchema = z.object({
  reason: z.string().trim().min(5).max(500),
});

adminRouter.get("/metrics", async (_request, response, next) => {
  try {
    const [
      totalUsers,
      verifiedUsers,
      activeActivities,
      completedActivities,
      reports,
      suspendedUsers,
      pendingVerification,
      disputes,
      totalActivities,
      pendingRequests,
      paymentRecords,
      adminActions,
    ] = await Promise.all([
      prisma.user.count({ where: includeNonDeletedUser }),
      prisma.identityVerification.count({ where: { status: "VERIFIED" } }),
      prisma.activity.count({
        where: {
          AND: [
            includeNonDeletedActivity,
            { status: { in: ["PUBLISHED", "ACTIVE"] } },
          ],
        },
      }),
      prisma.activity.count({
        where: { AND: [includeNonDeletedActivity, { status: "COMPLETED" }] },
      }),
      prisma.report.count({
        where: { status: { in: ["OPEN", "UNDER_REVIEW"] } },
      }),
      prisma.user.count({
        where: {
          AND: [includeNonDeletedUser, { status: "SUSPENDED" }],
        },
      }),
      prisma.identityVerification.count({
        where: { status: { in: ["PENDING", "REVIEW_REQUIRED"] } },
      }),
      prisma.dispute.count({ where: { status: "OPEN" } }),
      prisma.activity.count({ where: includeNonDeletedActivity }),
      prisma.activityRequest.count({ where: { status: "PENDING" } }),
      prisma.payment.count(),
      prisma.adminAction.count(),
    ]);
    success(response, {
      metrics: {
        totalUsers,
        verifiedUsers,
        activeActivities,
        completedActivities,
        reports,
        suspendedUsers,
        pendingVerification,
        disputes,
        totalActivities,
        pendingRequests,
        paymentRecords,
        adminActions,
      },
    });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/verifications", async (_request, response, next) => {
  try {
    const [items, total] = await Promise.all([
      prisma.identityVerification.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "asc" },
        take: 100,
        select: {
          id: true,
          userId: true,
          status: true,
          updatedAt: true,
          user: {
            select: {
              id: true,
              fullName: true,
              username: true,
              email: true,
              city: true,
              country: true,
            },
          },
        },
      }),
      prisma.identityVerification.count({ where: { status: "PENDING" } }),
    ]);
    success(response, {
      items: items.map(({ updatedAt, ...item }) => ({
        ...item,
        submittedAt: updatedAt,
      })),
      total,
    });
  } catch (error) {
    next(error);
  }
});

adminRouter.get(
  "/verifications/:userId/documents/:kind",
  async (request, response, next) => {
    try {
      const { userId, kind } = z
        .object({
          userId: z.string().min(1),
          kind: z.enum(["government-proof", "selfie"]),
        })
        .parse(request.params);
      const verification = await prisma.identityVerification.findUnique({
        where: { userId },
        select: {
          status: true,
          governmentProofCiphertext: true,
          governmentProofMimeType: true,
          selfieCiphertext: true,
          selfieMimeType: true,
        },
      });
      const ciphertext =
        kind === "government-proof"
          ? verification?.governmentProofCiphertext
          : verification?.selfieCiphertext;
      const mimeType =
        kind === "government-proof"
          ? verification?.governmentProofMimeType
          : verification?.selfieMimeType;
      if (verification?.status !== "PENDING" || !ciphertext || !mimeType) {
        throw new ApiError(
          404,
          "VERIFICATION_DOCUMENT_NOT_FOUND",
          "This pending verification document is unavailable.",
        );
      }
      const image = Buffer.from(decryptSensitiveValue(ciphertext), "base64");
      response.set({
        "Cache-Control": "private, no-store, max-age=0",
        "Content-Disposition": "inline",
        "Content-Type": mimeType,
        "X-Content-Type-Options": "nosniff",
      });
      response.send(image);
    } catch (error) {
      next(error);
    }
  },
);

adminRouter.delete("/users/:userId", async (request, response, next) => {
  try {
    const { reason } = actionSchema.parse(request.body);
    const admin = (request as AuthenticatedRequest).auth;
    const { userId } = z
      .object({ userId: z.string().min(1) })
      .parse(request.params);
    if (!admin || userId === admin.userId) {
      throw new ApiError(
        400,
        "INVALID_ADMIN_ACTION",
        "You cannot delete your own account.",
      );
    }
    const user = await prisma.user.findFirst({
      where: { id: userId, AND: [includeNonDeletedUser] },
      select: { id: true, role: true },
    });
    if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found.");
    if (user.role === "ADMIN") {
      throw new ApiError(
        409,
        "ADMIN_PROTECTED",
        "Administrator accounts cannot be deleted here.",
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { deletedAt: new Date() },
      });
      await disableUserActivities(tx, user.id);
      await tx.authSession.updateMany({
        where: {
          userId: user.id,
          OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }],
        },
        data: { revokedAt: new Date() },
      });
      await recordAdminAction(
        tx,
        admin.userId,
        "USER_DELETED",
        "USER",
        user.id,
        reason,
      );
    });
    success(response, { id: user.id, deleted: true });
  } catch (error) {
    next(error);
  }
});

adminRouter.post(
  "/verifications/:userId/review",
  async (request, response, next) => {
    try {
      const { decision, reason } = actionSchema
        .extend({ decision: z.enum(["APPROVE", "REJECT"]) })
        .parse(request.body);
      const admin = (request as AuthenticatedRequest).auth;
      const { userId } = z
        .object({ userId: z.string().min(1) })
        .parse(request.params);
      const verification = await prisma.identityVerification.findUnique({
        where: { userId },
        select: {
          id: true,
          status: true,
          governmentProofCiphertext: true,
          selfieCiphertext: true,
        },
      });
      if (!verification || verification.status !== "PENDING") {
        throw new ApiError(
          409,
          "VERIFICATION_NOT_PENDING",
          "This verification is no longer awaiting review.",
        );
      }
      if (
        !verification.governmentProofCiphertext ||
        !verification.selfieCiphertext
      ) {
        throw new ApiError(
          409,
          "VERIFICATION_DOCUMENTS_INCOMPLETE",
          "Both required images must be present before review.",
        );
      }

      const approved = decision === "APPROVE";
      const status = approved ? "VERIFIED" : "FAILED";
      await prisma.$transaction(async (tx) => {
        const updated = await tx.identityVerification.updateMany({
          where: { id: verification.id, status: "PENDING" },
          data: {
            status,
            verifiedAt: approved ? new Date() : null,
            reviewReason: reason,
            governmentProofCiphertext: null,
            governmentProofMimeType: null,
            selfieCiphertext: null,
            selfieMimeType: null,
          },
        });
        if (updated.count !== 1) {
          throw new ApiError(
            409,
            "VERIFICATION_NOT_PENDING",
            "This verification was already reviewed.",
          );
        }
        await tx.user.update({
          where: { id: userId },
          data: {
            status: approved ? "IDENTITY_VERIFIED" : "REGISTERED",
          },
        });
        const activitiesToRelease = approved
          ? await tx.activity.findMany({
              where: {
                creatorId: userId,
                status: "HELD_VERIFICATION",
                startsAt: { gt: new Date() },
                AND: [includeNonDeletedActivity],
              },
              select: { id: true, title: true },
            })
          : [];
        if (activitiesToRelease.length > 0) {
          await tx.activity.updateMany({
            where: {
              id: { in: activitiesToRelease.map(({ id }) => id) },
              status: "HELD_VERIFICATION",
            },
            data: { status: "PUBLISHED" },
          });
          await tx.notification.createMany({
            data: activitiesToRelease.map((activity) => ({
              userId,
              type: "ACTIVITY_PUBLISHED_AFTER_VERIFICATION",
              payload: {
                activityId: activity.id,
                activityTitle: activity.title,
              },
              readAt: null,
            })),
          });
        }
        await tx.verificationAttempt.create({
          data: {
            identityVerificationId: verification.id,
            stage: approved ? "ADMIN_APPROVED" : "ADMIN_REJECTED",
            status,
          },
        });
        await tx.notification.create({
          data: {
            userId,
            type: approved
              ? "IDENTITY_VERIFICATION_APPROVED"
              : "IDENTITY_VERIFICATION_REJECTED",
            payload: { reason },
            readAt: null,
          },
        });
        await recordAdminAction(
          tx,
          admin!.userId,
          `IDENTITY_VERIFICATION_${decision}`,
          "IDENTITY_VERIFICATION",
          verification.id,
          reason,
        );
      });
      success(response, { userId, status });
    } catch (error) {
      next(error);
    }
  },
);

adminRouter.get("/users", async (request, response, next) => {
  try {
    const { page, limit } = pageSchema.parse(request.query);
    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where: includeNonDeletedUser,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          city: true,
          country: true,
          status: true,
          suspensionReason: true,
          role: true,
          createdAt: true,
          emailVerifiedAt: true,
          profile: {
            select: {
              bio: true,
              interests: true,
              skills: true,
              languages: true,
              reliabilityScore: true,
              completedActivityCount: true,
              cancellationRate: true,
            },
          },
          identityVerification: {
            select: {
              id: true,
              status: true,
              verifiedAt: true,
              expiresAt: true,
              reviewReason: true,
              updatedAt: true,
            },
          },
          _count: {
            select: { activities: true, requests: true, reportsFiled: true },
          },
        },
      }),
      prisma.user.count({ where: includeNonDeletedUser }),
    ]);
    success(response, { items, page, limit, total });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/activities", async (request, response, next) => {
  try {
    const { page, limit } = pageSchema.parse(request.query);
    const [items, total] = await Promise.all([
      prisma.activity.findMany({
        where: includeNonDeletedActivity,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          title: true,
          status: true,
          startsAt: true,
          approximateLocation: true,
          priceMinor: true,
          currency: true,
          currentParticipants: true,
          maximumParticipants: true,
          createdAt: true,
          category: { select: { name: true } },
          creator: { select: { id: true, username: true } },
          _count: { select: { requests: true, reports: true } },
        },
      }),
      prisma.activity.count({ where: includeNonDeletedActivity }),
    ]);
    success(response, { items, page, limit, total });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/reports", async (request, response, next) => {
  try {
    const { page, limit } = pageSchema.parse(request.query);
    const [items, total] = await Promise.all([
      prisma.report.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          reason: true,
          details: true,
          status: true,
          createdAt: true,
          reporter: { select: { id: true, username: true } },
          subject: { select: { id: true, username: true } },
          activity: { select: { id: true, title: true } },
        },
      }),
      prisma.report.count(),
    ]);
    success(response, { items, page, limit, total });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/payments", async (request, response, next) => {
  try {
    const { page, limit } = pageSchema.parse(request.query);
    const [items, total] = await Promise.all([
      prisma.payment.findMany({
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          provider: true,
          status: true,
          amountMinor: true,
          currency: true,
          createdAt: true,
          userId: true,
          _count: { select: { refunds: true, disputes: true } },
        },
      }),
      prisma.payment.count(),
    ]);
    success(response, { items, page, limit, total });
  } catch (error) {
    next(error);
  }
});

adminRouter.get("/export/:dataset", async (request, response, next) => {
  try {
    const dataset = z
      .enum(["users", "activities", "reports", "payments"])
      .parse(request.params.dataset);
    let rows: string[][];
    if (dataset === "users") {
      const items = await prisma.user.findMany({
        where: includeNonDeletedUser,
        orderBy: { createdAt: "desc" },
        take: 5000,
        select: {
          id: true,
          username: true,
          role: true,
          status: true,
          city: true,
          country: true,
          createdAt: true,
        },
      });
      rows = [
        ["id", "username", "role", "status", "city", "country", "createdAt"],
        ...items.map((item) => [
          item.id,
          item.username,
          item.role,
          item.status,
          item.city ?? "",
          item.country ?? "",
          item.createdAt.toISOString(),
        ]),
      ];
    } else if (dataset === "activities") {
      const items = await prisma.activity.findMany({
        where: includeNonDeletedActivity,
        orderBy: { createdAt: "desc" },
        take: 5000,
        select: {
          id: true,
          title: true,
          status: true,
          priceMinor: true,
          currency: true,
          approximateLocation: true,
          startsAt: true,
          creator: { select: { username: true } },
        },
      });
      rows = [
        [
          "id",
          "title",
          "status",
          "priceMinor",
          "currency",
          "location",
          "startsAt",
          "creator",
        ],
        ...items.map((item) => [
          item.id,
          item.title,
          item.status,
          String(item.priceMinor),
          item.currency,
          item.approximateLocation,
          item.startsAt.toISOString(),
          item.creator.username,
        ]),
      ];
    } else if (dataset === "reports") {
      const items = await prisma.report.findMany({
        orderBy: { createdAt: "desc" },
        take: 5000,
        select: {
          id: true,
          reason: true,
          details: true,
          status: true,
          createdAt: true,
          reporter: { select: { username: true } },
          subject: { select: { username: true } },
          activity: { select: { title: true } },
        },
      });
      rows = [
        [
          "id",
          "reason",
          "details",
          "status",
          "createdAt",
          "reporter",
          "subject",
          "activity",
        ],
        ...items.map((item) => [
          item.id,
          item.reason,
          item.details ?? "",
          item.status,
          item.createdAt.toISOString(),
          item.reporter.username,
          item.subject?.username ?? "",
          item.activity?.title ?? "",
        ]),
      ];
    } else {
      const items = await prisma.payment.findMany({
        orderBy: { createdAt: "desc" },
        take: 5000,
        select: {
          id: true,
          provider: true,
          status: true,
          amountMinor: true,
          currency: true,
          createdAt: true,
          userId: true,
        },
      });
      rows = [
        [
          "id",
          "provider",
          "status",
          "amountMinor",
          "currency",
          "createdAt",
          "userId",
        ],
        ...items.map((item) => [
          item.id,
          item.provider,
          item.status,
          String(item.amountMinor),
          item.currency,
          item.createdAt.toISOString(),
          item.userId,
        ]),
      ];
    }
    const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\r\n");
    response
      .type("text/csv")
      .attachment(`anvesha-${dataset}-report.csv`)
      .send(csv);
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/users/:userId/suspend", async (request, response, next) => {
  try {
    const { reason } = actionSchema.parse(request.body);
    const admin = (request as AuthenticatedRequest).auth;
    const { userId } = z
      .object({ userId: z.string().min(1) })
      .parse(request.params);
    if (!admin || userId === admin.userId) {
      throw new ApiError(
        400,
        "INVALID_ADMIN_ACTION",
        "You cannot suspend your own account.",
      );
    }
    const user = await prisma.user.findFirst({
      where: { id: userId, AND: [includeNonDeletedUser] },
      select: {
        id: true,
        role: true,
        status: true,
      },
    });
    if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found.");
    if (user.role === "ADMIN") {
      throw new ApiError(
        409,
        "ADMIN_PROTECTED",
        "Administrator accounts cannot be suspended here.",
      );
    }
    if (user.status === "SUSPENDED") {
      success(response, { id: user.id, status: user.status });
      return;
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { status: "SUSPENDED", suspensionReason: reason },
      });
      await disableUserActivities(tx, user.id);
      await tx.authSession.updateMany({
        where: {
          userId: user.id,
          OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }],
        },
        data: { revokedAt: new Date() },
      });
      await tx.notification.create({
        data: {
          userId: user.id,
          type: "ACCOUNT_SUSPENDED",
          payload: { reason },
          readAt: null,
        },
      });
      await recordAdminAction(
        tx,
        admin.userId,
        "USER_SUSPENDED",
        "USER",
        user.id,
        reason,
      );
    });
    success(response, { id: user.id, status: "SUSPENDED" });
  } catch (error) {
    next(error);
  }
});

adminRouter.post("/users/:userId/restore", async (request, response, next) => {
  try {
    const { reason } = actionSchema.parse(request.body);
    const admin = (request as AuthenticatedRequest).auth;
    const { userId } = z
      .object({ userId: z.string().min(1) })
      .parse(request.params);
    const user = await prisma.user.findFirst({
      where: { id: userId, AND: [includeNonDeletedUser] },
      select: {
        id: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        identityVerification: { select: { status: true, expiresAt: true } },
      },
    });
    if (!user) throw new ApiError(404, "USER_NOT_FOUND", "User not found.");
    if (user.role === "ADMIN") {
      throw new ApiError(
        409,
        "ADMIN_PROTECTED",
        "Administrator accounts cannot be changed here.",
      );
    }
    if (user.status !== "SUSPENDED") {
      success(response, { id: user.id, status: user.status });
      return;
    }
    const identityStillValid =
      user.identityVerification?.status === "VERIFIED" &&
      (!user.identityVerification.expiresAt ||
        user.identityVerification.expiresAt > new Date());
    const status = identityStillValid
      ? "IDENTITY_VERIFIED"
      : user.emailVerifiedAt
        ? "EMAIL_VERIFIED"
        : "REGISTERED";
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { status, suspensionReason: null },
      });
      const disabledActivities = await tx.activity.findMany({
        where: { creatorId: user.id, suspendedStatus: { not: null } },
        select: { id: true, suspendedStatus: true },
      });
      for (const activity of disabledActivities) {
        if (!activity.suspendedStatus) continue;
        await tx.activity.update({
          where: { id: activity.id },
          data: { status: activity.suspendedStatus, suspendedStatus: null },
        });
      }
      await recordAdminAction(
        tx,
        admin!.userId,
        "USER_RESTORED",
        "USER",
        user.id,
        reason,
      );
    });
    success(response, { id: user.id, status });
  } catch (error) {
    next(error);
  }
});

adminRouter.post(
  "/activities/:activityId/status",
  async (request, response, next) => {
    try {
      const { reason, status } = actionSchema
        .extend({
          status: z.enum(["ARCHIVED", "CANCELLED"]),
        })
        .parse(request.body);
      const admin = (request as AuthenticatedRequest).auth;
      const { activityId } = z
        .object({ activityId: z.string().min(1) })
        .parse(request.params);
      const activity = await prisma.activity.findFirst({
        where: { id: activityId, AND: [includeNonDeletedActivity] },
        select: { id: true, status: true },
      });
      if (!activity)
        throw new ApiError(404, "ACTIVITY_NOT_FOUND", "Activity not found.");
      await prisma.$transaction(async (tx) => {
        await tx.activity.update({
          where: { id: activity.id },
          data: { status, suspendedStatus: null },
        });
        await recordAdminAction(
          tx,
          admin!.userId,
          `ACTIVITY_${status}`,
          "ACTIVITY",
          activity.id,
          reason,
        );
      });
      success(response, { id: activity.id, status });
    } catch (error) {
      next(error);
    }
  },
);

adminRouter.post(
  "/reports/:reportId/status",
  async (request, response, next) => {
    try {
      const { reason, status } = actionSchema
        .extend({
          status: z.nativeEnum(ReportStatus),
        })
        .parse(request.body);
      const admin = (request as AuthenticatedRequest).auth;
      const { reportId } = z
        .object({ reportId: z.string().min(1) })
        .parse(request.params);
      const report = await prisma.report.findUnique({
        where: { id: reportId },
        select: { id: true },
      });
      if (!report)
        throw new ApiError(404, "REPORT_NOT_FOUND", "Report not found.");
      await prisma.$transaction(async (tx) => {
        await tx.report.update({ where: { id: report.id }, data: { status } });
        await recordAdminAction(
          tx,
          admin!.userId,
          `REPORT_${status}`,
          "REPORT",
          report.id,
          reason,
        );
      });
      success(response, { id: report.id, status });
    } catch (error) {
      next(error);
    }
  },
);

async function disableUserActivities(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  const activities = await tx.activity.findMany({
    where: {
      creatorId: userId,
      AND: [includeNonDeletedActivity],
      suspendedStatus: null,
    },
    select: { id: true, status: true },
  });
  for (const activity of activities) {
    await tx.activity.update({
      where: { id: activity.id },
      data: {
        status: ActivityStatus.ARCHIVED,
        suspendedStatus: activity.status,
      },
    });
  }
}

async function recordAdminAction(
  tx: Prisma.TransactionClient,
  adminId: string,
  action: string,
  targetType: string,
  targetId: string,
  reason: string,
) {
  await tx.adminAction.create({
    data: { adminId, action, targetType, targetId, reason },
  });
  await tx.auditLog.create({
    data: {
      actorId: adminId,
      action,
      targetType,
      targetId,
      metadata: { reason },
    },
  });
}

function escapeCsv(value: string) {
  const safeValue = /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
}
