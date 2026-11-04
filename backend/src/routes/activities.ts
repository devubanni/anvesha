import { ActivityStatus, Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import {
  assertAccountEligibleToCreateActivity,
  assertActivityCapacity,
  assertActivityDescriptionAllowed,
  assertParticipantEligible,
} from "../services/activity-rules.js";
import { ApiError, invariant } from "../utils/errors.js";
import { success } from "../utils/responses.js";
import { withDecryptedProfilePicture } from "../utils/crypto.js";

export const activitiesRouter = Router();

const includeNonDeletedActivity: Prisma.ActivityWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};

const createActivitySchema = z
  .object({
    category: z.enum([
      "Paid Activity",
      "Promotion/Marketing Activity",
      "Hangout/Leisure Activity",
      "Accompany/Companion Activity",
      "Travel Activity",
      "Sports/Recreation",
      "Food/Dining",
      "Learning/Skill Sharing",
      "Event Participation",
      "Photography/Creative Activity",
      "Volunteer/Community Activity",
      "Professional/Networking",
      "Other Lawful Activity",
    ]),
    title: z.string().trim().min(5).max(100),
    description: z.string().trim().min(20).max(3000),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date().optional(),
    flexibleTiming: z.boolean().default(false),
    approximateLocation: z.string().trim().min(2).max(160),
    approximateLatitude: z.number().min(-90).max(90).optional(),
    approximateLongitude: z.number().min(-180).max(180).optional(),
    minimumParticipants: z.number().int().min(1).max(50).default(1),
    maximumParticipants: z.number().int().min(2).max(50),
    priceMinor: z.number().int().min(0).max(100_000_000).default(0),
    currency: z.string().length(3).default("INR"),
    requirements: z.record(z.unknown()).default({}),
    safetyRequirements: z.record(z.unknown()).default({}),
  })
  .refine((input) => !input.endsAt || input.endsAt > input.startsAt, {
    message: "End time must be after start time.",
    path: ["endsAt"],
  })
  .refine((input) => input.startsAt > new Date(), {
    message: "Activity start time must be in the future.",
    path: ["startsAt"],
  })
  .refine((input) => input.minimumParticipants <= input.maximumParticipants, {
    message: "Minimum participants cannot exceed the maximum.",
    path: ["minimumParticipants"],
  });

const requestSchema = z.object({
  interestReason: z.string().trim().min(8).max(1500),
  suitability: z.string().trim().min(8).max(1500),
  experience: z.string().trim().max(1500).optional(),
  note: z.string().trim().max(1500).optional(),
  rulesAccepted: z.literal(true),
});

activitiesRouter.get("/", async (request, response, next) => {
  try {
    const query = z
      .object({
        cursor: z.string().uuid().optional(),
        limit: z.coerce.number().int().min(1).max(50).default(20),
        category: z.string().max(80).optional(),
        city: z.string().max(100).optional(),
        freeOnly: z.enum(["true", "false"]).optional(),
      })
      .parse(request.query);
    const results = await prisma.activity.findMany({
      where: {
        status: { in: [ActivityStatus.PUBLISHED, ActivityStatus.ACTIVE] },
        AND: [includeNonDeletedActivity],
        startsAt: { gte: new Date() },
        ...(query.category ? { category: { name: query.category } } : {}),
        ...(query.city
          ? {
              approximateLocation: {
                contains: query.city,
                mode: "insensitive",
              },
            }
          : {}),
        ...(query.freeOnly === "true" ? { priceMinor: 0 } : {}),
      },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      take: query.limit + 1,
      ...(query.cursor ? { skip: 1, cursor: { id: query.cursor } } : {}),
      select: publicActivitySelect,
    });
    const hasMore = results.length > query.limit;
    const page = results.slice(0, query.limit);
    success(response, {
      items: page.map(toPublicActivity),
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
    });
  } catch (error) {
    next(error);
  }
});

activitiesRouter.get(
  "/mine",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const userId = request.auth!.userId;
      const activities = await prisma.activity.findMany({
        where: {
          AND: [includeNonDeletedActivity],
          startsAt: { gte: new Date() },
          status: {
            in: [
              ActivityStatus.PUBLISHED,
              ActivityStatus.ACTIVE,
              ActivityStatus.FULL,
              ActivityStatus.HELD_VERIFICATION,
              ActivityStatus.CANCELLED,
            ],
          },
          OR: [
            { creatorId: userId },
            { participants: { some: { userId } } },
            { requests: { some: { userId, status: "PENDING" } } },
          ],
        },
        orderBy: [{ startsAt: "asc" }, { id: "asc" }],
        select: {
          ...publicActivitySelect,
          creatorId: true,
          participants: { where: { userId }, select: { userId: true } },
          requests: {
            where: { userId, status: "PENDING" },
            select: { id: true },
          },
        },
      });
      success(response, {
        items: activities.map(
          ({ creatorId, participants, requests, ...activity }) => ({
            ...toPublicActivity(activity),
            relationship:
              creatorId === userId
                ? "CREATED"
                : participants.length > 0
                  ? "JOINED"
                  : "REQUESTED",
            participationConfirmed: participants.length > 0,
            requestPending: requests.length > 0,
            pendingRequestId: requests[0]?.id ?? null,
          }),
        ),
      });
    } catch (error) {
      next(error);
    }
  },
);

activitiesRouter.post(
  "/",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const input = createActivitySchema.parse(request.body);
      assertActivityDescriptionAllowed(input.title, input.description);
      if (input.priceMinor > 0) {
        throw new ApiError(
          503,
          "PAYMENT_PROVIDER_UNAVAILABLE",
          "Paid activities cannot be published until a payment provider is configured.",
        );
      }
      assertLawfulRequirements(input.requirements);
      const category = await prisma.activityCategory.upsert({
        where: { name: input.category },
        update: {},
        create: { name: input.category },
      });
      const result = await prisma.$transaction(async (tx) => {
        const creator = await tx.user.findUnique({
          where: { id: request.auth!.userId },
          select: {
            role: true,
            status: true,
            dateOfBirth: true,
            identityVerification: {
              select: { status: true, verifiedAt: true, expiresAt: true },
            },
          },
        });
        if (!creator)
          throw new ApiError(404, "USER_NOT_FOUND", "Account was not found.");
        assertAccountEligibleToCreateActivity({
          status: creator.status,
          dateOfBirth: creator.dateOfBirth,
        });
        const verification = creator.identityVerification;
        const verified =
          creator.role === "ADMIN" ||
          (verification?.status === "VERIFIED" &&
            verification.verifiedAt !== null &&
            verification.verifiedAt <= new Date() &&
            (verification.expiresAt === null ||
              verification.expiresAt > new Date()) &&
            ["IDENTITY_VERIFIED", "ACTIVE"].includes(creator.status));
        const status = verified
          ? ActivityStatus.PUBLISHED
          : ActivityStatus.HELD_VERIFICATION;
        const created = await tx.activity.create({
          data: {
            creatorId: request.auth!.userId,
            categoryId: category.id,
            title: input.title,
            description: input.description,
            status,
            startsAt: input.startsAt,
            endsAt: input.endsAt,
            flexibleTiming: input.flexibleTiming,
            minimumParticipants: input.minimumParticipants,
            maximumParticipants: input.maximumParticipants,
            currentParticipants: 1,
            priceMinor: input.priceMinor,
            currency: input.currency.toUpperCase(),
            requirements: input.requirements as Prisma.InputJsonValue,
            safetyRequirements:
              input.safetyRequirements as Prisma.InputJsonValue,
            approximateLocation: input.approximateLocation,
            ...(input.approximateLatitude !== undefined &&
            input.approximateLongitude !== undefined
              ? {
                  approximateLatitude: input.approximateLatitude,
                  approximateLongitude: input.approximateLongitude,
                }
              : {}),
            privacyRadiusMeters: 1000,
            deletedAt: null,
          },
          select: publicActivitySelect,
        });
        await tx.activityParticipant.create({
          data: { activityId: created.id, userId: request.auth!.userId },
        });
        await tx.auditLog.create({
          data: {
            actorId: request.auth!.userId,
            action: verified
              ? "ACTIVITY_PUBLISHED"
              : "ACTIVITY_HELD_FOR_VERIFICATION",
            targetType: "ACTIVITY",
            targetId: created.id,
            metadata: { category: input.category, status },
          },
        });
        if (!verified) {
          await tx.notification.create({
            data: {
              userId: request.auth!.userId,
              type: "ACTIVITY_HELD_FOR_VERIFICATION",
              payload: {
                activityId: created.id,
                activityTitle: created.title,
              },
              readAt: null,
            },
          });
        }
        return { activity: created, heldForVerification: !verified };
      });
      success(
        response,
        {
          activity: toPublicActivity(result.activity),
          heldForVerification: result.heldForVerification,
        },
        201,
      );
    } catch (error) {
      next(error);
    }
  },
);

activitiesRouter.post(
  "/:id/cancel",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const creatorId = request.auth!.userId;
      const now = new Date();
      const result = await prisma.$transaction(async (tx) => {
        const activity = await tx.activity.findFirst({
          where: { id, AND: [includeNonDeletedActivity] },
          select: {
            id: true,
            creatorId: true,
            title: true,
            status: true,
            startsAt: true,
            currentParticipants: true,
          },
        });
        if (!activity)
          throw new ApiError(404, "ACTIVITY_NOT_FOUND", "Activity not found.");
        invariant(
          activity.creatorId === creatorId,
          403,
          "CREATOR_REQUIRED",
          "Only the activity creator can cancel this activity.",
        );
        invariant(
          new Set<ActivityStatus>([
            ActivityStatus.PUBLISHED,
            ActivityStatus.ACTIVE,
            ActivityStatus.FULL,
            ActivityStatus.HELD_VERIFICATION,
          ]).has(activity.status) && activity.startsAt > now,
          409,
          "ACTIVITY_NOT_CANCELLABLE",
          "Only upcoming activities can be cancelled.",
        );
        const changed = await tx.activity.updateMany({
          where: {
            id,
            creatorId,
            status: {
              in: [
                ActivityStatus.PUBLISHED,
                ActivityStatus.ACTIVE,
                ActivityStatus.FULL,
                ActivityStatus.HELD_VERIFICATION,
              ],
            },
            startsAt: { gt: now },
          },
          data: { status: ActivityStatus.CANCELLED },
        });
        invariant(
          changed.count === 1,
          409,
          "ACTIVITY_NOT_CANCELLABLE",
          "This activity changed and can no longer be cancelled.",
        );
        const pendingRequests = await tx.activityRequest.findMany({
          where: { activityId: id, status: "PENDING" },
          select: { id: true, userId: true },
        });
        if (pendingRequests.length > 0) {
          await tx.activityRequest.updateMany({
            where: { activityId: id, status: "PENDING" },
            data: { status: "REJECTED" },
          });
        }
        const joinedParticipants = await tx.activityParticipant.findMany({
          where: { activityId: id, userId: { not: creatorId } },
          select: { userId: true },
        });
        const cancelledMatches = await tx.match.updateMany({
          where: {
            activityId: id,
            status: { notIn: ["COMPLETED", "CANCELLED", "DISPUTED"] },
          },
          data: { status: "CANCELLED" },
        });
        const conversation = await tx.conversation.findUnique({
          where: { activityId: id },
          select: { id: true },
        });
        if (conversation) {
          await tx.conversationParticipant.updateMany({
            where: { conversationId: conversation.id, leftAt: null },
            data: { leftAt: now },
          });
        }
        await tx.notification.createMany({
          data: [
            ...pendingRequests.map(({ id: requestId, userId }) => ({
              userId,
              type: "ACTIVITY_CANCELLED",
              payload: {
                activityId: id,
                requestId,
                activityTitle: activity.title,
                relationship: "REQUESTED",
              },
              readAt: null,
            })),
            ...joinedParticipants.map(({ userId }) => ({
              userId,
              type: "ACTIVITY_CANCELLED",
              payload: {
                activityId: id,
                activityTitle: activity.title,
                relationship: "JOINED",
              },
              readAt: null,
            })),
          ],
        });
        await tx.auditLog.create({
          data: {
            actorId: creatorId,
            action: "ACTIVITY_CANCELLED",
            targetType: "ACTIVITY",
            targetId: id,
            metadata: {
              cancelledRequestCount: pendingRequests.length,
              notifiedParticipantCount: joinedParticipants.length,
              cancelledMatchCount: cancelledMatches.count,
            },
          },
        });
        return {
          id,
          status: ActivityStatus.CANCELLED,
          cancelledRequestCount: pendingRequests.length,
          notifiedParticipantCount: joinedParticipants.length,
          cancelledMatchCount: cancelledMatches.count,
        };
      });
      success(response, { activity: result });
    } catch (error) {
      next(error);
    }
  },
);

activitiesRouter.get("/:id", async (request, response, next) => {
  try {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
    const activity = await prisma.activity.findFirst({
      where: {
        id,
        AND: [includeNonDeletedActivity],
        status: {
          in: [
            ActivityStatus.PUBLISHED,
            ActivityStatus.ACTIVE,
            ActivityStatus.FULL,
          ],
        },
      },
      select: publicActivitySelect,
    });
    if (!activity)
      throw new ApiError(
        404,
        "ACTIVITY_NOT_FOUND",
        "This activity is not available.",
      );
    success(response, { activity: toPublicActivity(activity) });
  } catch (error) {
    next(error);
  }
});

activitiesRouter.post(
  "/:id/requests",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const input = requestSchema.parse(request.body);
      assertActivityDescriptionAllowed(
        "",
        `${input.interestReason}\n${input.suitability}\n${input.experience ?? ""}\n${input.note ?? ""}`,
      );
      const [user, activity] = await Promise.all([
        prisma.user.findUnique({
          where: { id: request.auth!.userId },
          select: {
            status: true,
            dateOfBirth: true,
            identityVerification: {
              select: { status: true, verifiedAt: true, expiresAt: true },
            },
          },
        }),
        prisma.activity.findFirst({
          where: {
            id,
            AND: [includeNonDeletedActivity],
            status: { in: [ActivityStatus.PUBLISHED, ActivityStatus.ACTIVE] },
          },
          select: {
            id: true,
            creatorId: true,
            status: true,
            currentParticipants: true,
            maximumParticipants: true,
          },
        }),
      ]);
      if (!user)
        throw new ApiError(404, "USER_NOT_FOUND", "Account was not found.");
      if (!activity)
        throw new ApiError(
          404,
          "ACTIVITY_CLOSED",
          "This activity is no longer accepting participants.",
        );
      invariant(
        activity.creatorId !== request.auth!.userId,
        400,
        "OWN_ACTIVITY",
        "You cannot request to join your own activity.",
      );
      assertParticipantEligible({
        status: user.status,
        dateOfBirth: user.dateOfBirth,
        identityStatus: user.identityVerification?.status,
        identityVerifiedAt: user.identityVerification?.verifiedAt,
        identityExpiresAt: user.identityVerification?.expiresAt,
      });
      assertActivityCapacity(
        activity.currentParticipants,
        activity.maximumParticipants,
      );
      const isBlocked = await prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: request.auth!.userId, blockedId: activity.creatorId },
            { blockerId: activity.creatorId, blockedId: request.auth!.userId },
          ],
        },
        select: { id: true },
      });
      invariant(
        !isBlocked,
        403,
        "USER_BLOCKED",
        "This activity is unavailable to your account.",
      );
      const created = await prisma.$transaction(async (tx) => {
        const existingRequest = await tx.activityRequest.findUnique({
          where: {
            activityId_userId: {
              activityId: id,
              userId: request.auth!.userId,
            },
          },
          select: { id: true, status: true },
        });
        let joinRequest;
        if (existingRequest?.status === "WITHDRAWN") {
          const reopened = await tx.activityRequest.updateMany({
            where: { id: existingRequest.id, status: "WITHDRAWN" },
            data: {
              status: "PENDING",
              interestReason: input.interestReason,
              suitability: input.suitability,
              experience: input.experience,
              note: input.note,
            },
          });
          invariant(
            reopened.count === 1,
            409,
            "REQUEST_ALREADY_EXISTS",
            "This request has already been handled.",
          );
          joinRequest = await tx.activityRequest.findUniqueOrThrow({
            where: { id: existingRequest.id },
            select: {
              id: true,
              activityId: true,
              status: true,
              createdAt: true,
            },
          });
        } else {
          if (existingRequest) {
            throw new ApiError(
              409,
              "REQUEST_ALREADY_EXISTS",
              "You have already requested to join this activity.",
            );
          }
          joinRequest = await tx.activityRequest.create({
            data: {
              activityId: id,
              userId: request.auth!.userId,
              interestReason: input.interestReason,
              suitability: input.suitability,
              experience: input.experience,
              note: input.note,
            },
            select: {
              id: true,
              activityId: true,
              status: true,
              createdAt: true,
            },
          });
        }
        await tx.notification.create({
          data: {
            userId: activity.creatorId,
            type: "ACTIVITY_JOIN_REQUEST",
            payload: { activityId: id, requestId: joinRequest.id },
            readAt: null,
          },
        });
        return joinRequest;
      });
      success(response, { request: created }, 201);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        next(
          new ApiError(
            409,
            "REQUEST_ALREADY_EXISTS",
            "You have already requested to join this activity.",
          ),
        );
        return;
      }
      next(error);
    }
  },
);

activitiesRouter.get(
  "/:id/requests",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const activity = await prisma.activity.findUnique({
        where: { id },
        select: {
          id: true,
          creatorId: true,
          title: true,
          description: true,
          startsAt: true,
          endsAt: true,
          approximateLocation: true,
          priceMinor: true,
          currency: true,
          currentParticipants: true,
          maximumParticipants: true,
          category: { select: { name: true } },
        },
      });
      invariant(
        activity?.creatorId === request.auth!.userId,
        403,
        "CREATOR_REQUIRED",
        "Only the activity creator can review join requests.",
      );
      const requests = await prisma.activityRequest.findMany({
        where: { activityId: id, status: "PENDING" },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          interestReason: true,
          suitability: true,
          experience: true,
          note: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              username: true,
              fullName: true,
              city: true,
              country: true,
              identityVerification: {
                select: { status: true, verifiedAt: true, expiresAt: true },
              },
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
      });
      success(response, {
        activity,
        requests: requests.map((joinRequest) => ({
          ...joinRequest,
          user: {
            ...joinRequest.user,
            profile: joinRequest.user.profile
              ? withDecryptedProfilePicture(joinRequest.user.profile)
              : null,
          },
        })),
      });
    } catch (error) {
      next(error);
    }
  },
);

activitiesRouter.post(
  "/requests/:requestId/withdraw",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { requestId } = z
        .object({ requestId: z.string().uuid() })
        .parse(request.params);
      const userId = request.auth!.userId;
      const result = await prisma.$transaction(async (tx) => {
        const joinRequest = await tx.activityRequest.findUnique({
          where: { id: requestId },
          select: {
            id: true,
            activityId: true,
            userId: true,
            status: true,
            activity: { select: { creatorId: true, title: true } },
          },
        });
        if (!joinRequest)
          throw new ApiError(
            404,
            "REQUEST_NOT_FOUND",
            "This request could not be found.",
          );
        invariant(
          joinRequest.userId === userId,
          403,
          "REQUESTER_REQUIRED",
          "Only the requester can withdraw this request.",
        );
        invariant(
          joinRequest.status === "PENDING",
          409,
          "REQUEST_NOT_PENDING",
          "Only pending requests can be withdrawn.",
        );
        const withdrawn = await tx.activityRequest.updateMany({
          where: { id: requestId, userId, status: "PENDING" },
          data: { status: "WITHDRAWN" },
        });
        invariant(
          withdrawn.count === 1,
          409,
          "REQUEST_NOT_PENDING",
          "This request has already been handled.",
        );
        await tx.notification.create({
          data: {
            userId: joinRequest.activity.creatorId,
            type: "ACTIVITY_REQUEST_WITHDRAWN",
            payload: {
              activityId: joinRequest.activityId,
              activityTitle: joinRequest.activity.title,
              requestId,
            },
            readAt: null,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: userId,
            action: "ACTIVITY_REQUEST_WITHDRAWN",
            targetType: "ACTIVITY_REQUEST",
            targetId: requestId,
            metadata: { activityId: joinRequest.activityId },
          },
        });
        return { id: requestId, status: "WITHDRAWN" };
      });
      success(response, { request: result });
    } catch (error) {
      next(error);
    }
  },
);

activitiesRouter.post(
  "/requests/:requestId/accept",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { requestId } = z
        .object({ requestId: z.string().uuid() })
        .parse(request.params);
      const result = await prisma.$transaction(async (tx) => {
        const joinRequest = await tx.activityRequest.findUnique({
          where: { id: requestId },
          include: {
            activity: {
              select: {
                id: true,
                creatorId: true,
                currentParticipants: true,
                maximumParticipants: true,
                status: true,
              },
            },
            user: {
              select: {
                id: true,
                status: true,
                dateOfBirth: true,
                identityVerification: {
                  select: { status: true, verifiedAt: true, expiresAt: true },
                },
              },
            },
          },
        });
        if (!joinRequest)
          throw new ApiError(
            404,
            "REQUEST_NOT_FOUND",
            "This request could not be found.",
          );
        invariant(
          joinRequest.activity.creatorId === request.auth!.userId,
          403,
          "CREATOR_REQUIRED",
          "Only the activity creator can accept requests.",
        );
        invariant(
          joinRequest.status === "PENDING",
          409,
          "REQUEST_NOT_PENDING",
          "This request is no longer pending.",
        );
        assertParticipantEligible({
          status: joinRequest.user.status,
          dateOfBirth: joinRequest.user.dateOfBirth,
          identityStatus: joinRequest.user.identityVerification?.status,
          identityVerifiedAt: joinRequest.user.identityVerification?.verifiedAt,
          identityExpiresAt: joinRequest.user.identityVerification?.expiresAt,
        });
        assertActivityCapacity(
          joinRequest.activity.currentParticipants,
          joinRequest.activity.maximumParticipants,
        );
        const capacity = await tx.activity.updateMany({
          where: {
            id: joinRequest.activity.id,
            status: { in: [ActivityStatus.PUBLISHED, ActivityStatus.ACTIVE] },
            currentParticipants: {
              lt: joinRequest.activity.maximumParticipants,
            },
          },
          data: { currentParticipants: { increment: 1 } },
        });
        invariant(
          capacity.count === 1,
          409,
          "ACTIVITY_FULL",
          "This activity is no longer accepting participants.",
        );
        const requestAccepted = await tx.activityRequest.updateMany({
          where: { id: requestId, status: "PENDING" },
          data: { status: "ACCEPTED" },
        });
        invariant(
          requestAccepted.count === 1,
          409,
          "REQUEST_NOT_PENDING",
          "This request has already been handled.",
        );
        const participant = await tx.activityParticipant.create({
          data: {
            activityId: joinRequest.activity.id,
            userId: joinRequest.user.id,
          },
        });
        const match = await tx.match.create({
          data: {
            activityId: joinRequest.activity.id,
            requestId,
            creatorId: joinRequest.activity.creatorId,
            participantId: joinRequest.user.id,
            status: "VERIFICATION_PENDING",
          },
          select: {
            id: true,
            status: true,
            activityId: true,
            participantId: true,
          },
        });
        const conversation = await tx.conversation.upsert({
          where: { activityId: joinRequest.activity.id },
          create: {
            activityId: joinRequest.activity.id,
            participants: {
              create: [
                { userId: joinRequest.activity.creatorId, leftAt: null },
                { userId: joinRequest.user.id, leftAt: null },
              ],
            },
          },
          update: {},
          select: { id: true },
        });
        await tx.conversationParticipant.upsert({
          where: {
            conversationId_userId: {
              conversationId: conversation.id,
              userId: joinRequest.activity.creatorId,
            },
          },
          create: {
            conversationId: conversation.id,
            userId: joinRequest.activity.creatorId,
            leftAt: null,
          },
          update: { leftAt: null },
        });
        await tx.conversationParticipant.upsert({
          where: {
            conversationId_userId: {
              conversationId: conversation.id,
              userId: joinRequest.user.id,
            },
          },
          create: {
            conversationId: conversation.id,
            userId: joinRequest.user.id,
            leftAt: null,
          },
          update: { leftAt: null },
        });
        const full =
          joinRequest.activity.currentParticipants + 1 >=
          joinRequest.activity.maximumParticipants;
        if (full) {
          await tx.activity.update({
            where: { id: joinRequest.activity.id },
            data: { status: ActivityStatus.FULL },
          });
        }
        await tx.auditLog.create({
          data: {
            actorId: request.auth!.userId,
            action: "ACTIVITY_REQUEST_ACCEPTED",
            targetType: "MATCH",
            targetId: match.id,
            metadata: {
              activityId: joinRequest.activity.id,
              participantId: joinRequest.user.id,
            },
          },
        });
        await tx.notification.create({
          data: {
            userId: joinRequest.user.id,
            type: "ACTIVITY_REQUEST_ACCEPTED",
            payload: {
              activityId: joinRequest.activity.id,
              matchId: match.id,
              conversationId: conversation.id,
            },
            readAt: null,
          },
        });
        return {
          match,
          participant,
          activityFull: full,
          conversationId: conversation.id,
        };
      });
      success(response, result);
    } catch (error) {
      if (isTransactionConflict(error)) {
        next(
          new ApiError(
            409,
            "ACTIVITY_CAPACITY_CONFLICT",
            "Another request was accepted at the same time. Refresh the activity and try again.",
          ),
        );
        return;
      }
      next(error);
    }
  },
);

activitiesRouter.post(
  "/requests/:requestId/reject",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const { requestId } = z
        .object({ requestId: z.string().uuid() })
        .parse(request.params);
      const joinRequest = await prisma.activityRequest.findUnique({
        where: { id: requestId },
        include: { activity: { select: { creatorId: true } } },
      });
      invariant(
        joinRequest?.activity.creatorId === request.auth!.userId,
        403,
        "CREATOR_REQUIRED",
        "Only the activity creator can reject requests.",
      );
      invariant(
        joinRequest.status === "PENDING",
        409,
        "REQUEST_NOT_PENDING",
        "This request is no longer pending.",
      );
      const updated = await prisma.$transaction(async (tx) => {
        const rejected = await tx.activityRequest.updateMany({
          where: { id: requestId, status: "PENDING" },
          data: { status: "REJECTED" },
        });
        invariant(
          rejected.count === 1,
          409,
          "REQUEST_NOT_PENDING",
          "This request has already been handled.",
        );
        await tx.auditLog.create({
          data: {
            actorId: request.auth!.userId,
            action: "ACTIVITY_REQUEST_REJECTED",
            targetType: "ACTIVITY_REQUEST",
            targetId: requestId,
            metadata: {},
          },
        });
        await tx.notification.create({
          data: {
            userId: joinRequest.userId,
            type: "ACTIVITY_REQUEST_REJECTED",
            payload: { activityId: joinRequest.activityId, requestId },
            readAt: null,
          },
        });
        return { id: requestId, status: "REJECTED" };
      });
      success(response, { request: updated });
    } catch (error) {
      next(error);
    }
  },
);

const publicActivitySelect = {
  id: true,
  title: true,
  description: true,
  status: true,
  startsAt: true,
  endsAt: true,
  minimumParticipants: true,
  maximumParticipants: true,
  currentParticipants: true,
  priceMinor: true,
  currency: true,
  approximateLocation: true,
  approximateLatitude: true,
  approximateLongitude: true,
  category: { select: { name: true } },
  creator: {
    select: {
      id: true,
      username: true,
      city: true,
      identityVerification: {
        select: { status: true, verifiedAt: true, expiresAt: true },
      },
      profile: {
        select: { reliabilityScore: true, completedActivityCount: true },
      },
    },
  },
} satisfies Prisma.ActivitySelect;

function toPublicActivity(
  activity: Prisma.ActivityGetPayload<{ select: typeof publicActivitySelect }>,
) {
  return {
    id: activity.id,
    title: activity.title,
    description: activity.description,
    status: activity.status,
    startsAt: activity.startsAt,
    endsAt: activity.endsAt,
    participants: {
      current: activity.currentParticipants,
      maximum: activity.maximumParticipants,
    },
    availableSpots: Math.max(
      0,
      activity.maximumParticipants - activity.currentParticipants,
    ),
    price: { amountMinor: activity.priceMinor, currency: activity.currency },
    approximateLocation: activity.approximateLocation,
    approximateCoordinates:
      activity.approximateLatitude !== null &&
      activity.approximateLatitude !== undefined &&
      activity.approximateLongitude !== null &&
      activity.approximateLongitude !== undefined
        ? {
            latitude: Number(activity.approximateLatitude.toFixed(2)),
            longitude: Number(activity.approximateLongitude.toFixed(2)),
          }
        : null,
    category: activity.category?.name ?? "Other Lawful Activity",
    creator: {
      id: activity.creator.id,
      username: activity.creator.username,
      city: activity.creator.city,
      identityVerified:
        activity.creator.identityVerification?.status === "VERIFIED" &&
        activity.creator.identityVerification.verifiedAt != null &&
        (activity.creator.identityVerification.expiresAt == null ||
          activity.creator.identityVerification.expiresAt > new Date()),
      reliabilityScore: activity.creator.profile?.reliabilityScore ?? 0,
      completedActivityCount:
        activity.creator.profile?.completedActivityCount ?? 0,
    },
  };
}

function isUniqueConstraintError(error: unknown): error is { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function isTransactionConflict(error: unknown): error is { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

function assertLawfulRequirements(requirements: Record<string, unknown>) {
  const prohibited = new Set([
    "race",
    "ethnicity",
    "religion",
    "nationality",
    "gender",
    "genderidentity",
    "sexualorientation",
    "disability",
    "politicalopinion",
    "maritalstatus",
    "pregnancy",
    "medicalhistory",
  ]);
  if (
    Object.keys(requirements).some((key) =>
      prohibited.has(key.replace(/[^a-z0-9]/gi, "").toLowerCase()),
    )
  ) {
    throw new ApiError(
      422,
      "DISCRIMINATORY_REQUIREMENT",
      "Requirements must relate to the activity and may not target protected characteristics.",
    );
  }
}
