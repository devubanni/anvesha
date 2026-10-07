import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { invariant } from "../utils/errors.js";
import { success } from "../utils/responses.js";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get(
  "/",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const items = await prisma.notification.findMany({
        where: { userId: request.auth!.userId },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          type: true,
          payload: true,
          readAt: true,
          createdAt: true,
        },
      });
      success(response, {
        items,
        unreadCount: items.filter((item) => item.readAt === null).length,
      });
    } catch (error) {
      next(error);
    }
  },
);

notificationsRouter.post(
  "/:notificationId/read",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { notificationId } = z
        .object({ notificationId: z.string().uuid() })
        .parse(request.params);
      const updated = await prisma.notification.updateMany({
        where: { id: notificationId, userId: request.auth!.userId },
        data: { readAt: new Date() },
      });
      invariant(
        updated.count === 1,
        404,
        "NOTIFICATION_NOT_FOUND",
        "This notification was not found.",
      );
      success(response, { id: notificationId, read: true });
    } catch (error) {
      next(error);
    }
  },
);

notificationsRouter.post(
  "/read-all",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const updated = await prisma.notification.updateMany({
        where: { userId: request.auth!.userId, readAt: null },
        data: { readAt: new Date() },
      });
      success(response, { updated: updated.count });
    } catch (error) {
      next(error);
    }
  },
);
