import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { ApiError, invariant } from "../utils/errors.js";
import { success } from "../utils/responses.js";
import { withDecryptedProfilePicture } from "../utils/crypto.js";

export const messagingRouter = Router();
messagingRouter.use(requireAuth);

messagingRouter.get(
  "/",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const conversations = await prisma.conversation.findMany({
        where: {
          participants: {
            some: { userId: request.auth!.userId, leftAt: null },
          },
        },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          activity: {
            select: {
              id: true,
              title: true,
              startsAt: true,
              approximateLocation: true,
              status: true,
            },
          },
          participants: {
            where: { leftAt: null },
            select: {
              userId: true,
              user: {
                select: {
                  username: true,
                  fullName: true,
                  city: true,
                  country: true,
                  profile: {
                    select: {
                      bio: true,
                      interests: true,
                      skills: true,
                      languages: true,
                      profilePictureCiphertext: true,
                      reliabilityScore: true,
                      completedActivityCount: true,
                    },
                  },
                },
              },
            },
          },
          messages: {
            where: { deletedAt: null },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { body: true, createdAt: true },
          },
        },
      });
      success(response, {
        conversations: conversations
          .filter((conversation) => conversation.activity.status !== "ARCHIVED")
          .map((conversation) => ({
            id: conversation.id,
            activity: {
              id: conversation.activity.id,
              title: conversation.activity.title,
              startsAt: conversation.activity.startsAt,
              approximateLocation: conversation.activity.approximateLocation,
            },
            participants: conversation.participants.map((participant) => ({
              userId: participant.userId,
              username: participant.user.username,
              fullName: participant.user.fullName,
              city: participant.user.city,
              country: participant.user.country,
              profile: participant.user.profile
                ? withDecryptedProfilePicture(participant.user.profile)
                : null,
            })),
            lastMessage: conversation.messages[0] ?? null,
          })),
      });
    } catch (error) {
      next(error);
    }
  },
);

messagingRouter.get(
  "/:conversationId/messages",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { conversationId } = z
        .object({ conversationId: z.string().uuid() })
        .parse(request.params);
      await assertParticipant(conversationId, request.auth!.userId);
      const messages = await prisma.message.findMany({
        where: { conversationId, deletedAt: null },
        orderBy: { createdAt: "asc" },
        take: 200,
        select: {
          id: true,
          senderId: true,
          body: true,
          createdAt: true,
          sender: { select: { username: true } },
        },
      });
      success(response, {
        messages: messages.map(({ sender, ...message }) => ({
          ...message,
          senderUsername: sender.username,
        })),
      });
    } catch (error) {
      next(error);
    }
  },
);

messagingRouter.post(
  "/:conversationId/messages",
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { conversationId } = z
        .object({ conversationId: z.string().uuid() })
        .parse(request.params);
      const { body } = z
        .object({ body: z.string().trim().min(1).max(2000) })
        .parse(request.body);
      const members = await assertParticipant(
        conversationId,
        request.auth!.userId,
      );
      const blocked = await prisma.block.findFirst({
        where: {
          OR: members
            .filter((member) => member.userId !== request.auth!.userId)
            .map((member) => ({
              OR: [
                { blockerId: request.auth!.userId, blockedId: member.userId },
                { blockerId: member.userId, blockedId: request.auth!.userId },
              ],
            })),
        },
        select: { id: true },
      });
      invariant(
        !blocked,
        403,
        "CONVERSATION_BLOCKED",
        "Messaging is unavailable because a participant is blocked.",
      );
      const created = await prisma.$transaction(async (tx) => {
        const message = await tx.message.create({
          data: {
            conversationId,
            senderId: request.auth!.userId,
            body,
            deletedAt: null,
          },
          select: {
            id: true,
            senderId: true,
            body: true,
            createdAt: true,
            sender: { select: { username: true } },
          },
        });
        await tx.notification.createMany({
          data: members
            .filter((member) => member.userId !== request.auth!.userId)
            .map((member) => ({
              userId: member.userId,
              type: "NEW_MESSAGE",
              payload: { conversationId, messageId: message.id },
              readAt: null,
            })),
        });
        return message;
      });
      success(
        response,
        {
          message: {
            id: created.id,
            senderId: created.senderId,
            senderUsername: created.sender.username,
            body: created.body,
            createdAt: created.createdAt,
          },
        },
        201,
      );
    } catch (error) {
      next(error);
    }
  },
);

async function assertParticipant(conversationId: string, userId: string) {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      participants: { some: { userId, leftAt: null } },
    },
    select: {
      activity: { select: { status: true } },
      participants: {
        where: { leftAt: null },
        select: { userId: true },
      },
    },
  });
  if (!conversation)
    throw new ApiError(
      404,
      "CONVERSATION_NOT_FOUND",
      "This conversation is unavailable.",
    );
  if (conversation.activity.status === "ARCHIVED") {
    throw new ApiError(
      404,
      "CONVERSATION_NOT_FOUND",
      "This conversation is unavailable.",
    );
  }
  return conversation.participants;
}
