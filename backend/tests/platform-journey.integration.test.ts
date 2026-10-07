import { afterAll, beforeAll, describe, expect, it } from "vitest";
import argon2 from "argon2";
import type { AddressInfo } from "node:net";

type Envelope<T> =
  | { success: true; data: T; error: null }
  | { success: false; data: null; error: { code: string; message: string } };

const enabled = process.env.RUN_DB_INTEGRATION === "true";

describe.skipIf(!enabled)("Mongo-backed user journey", () => {
  let prisma!: typeof import("../src/config/database.js").prisma;
  let app!: typeof import("../src/app.js").app;
  let server: ReturnType<typeof import("../src/app.js").app.listen>;
  let baseUrl = "";
  const userIds: string[] = [];
  const activityIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = "development";
    ({ app } = await import("../src/app.js"));
    ({ prisma } = await import("../src/config/database.js"));
    server = app.listen(0);
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}/api`;
  });

  afterAll(async () => {
    if (userIds.length) {
      const conversations = activityIds.length
        ? await prisma.conversation.findMany({
            where: { activityId: { in: activityIds } },
            select: { id: true },
          })
        : [];
      const conversationIds = conversations.map(({ id }) => id);
      const verifications = await prisma.identityVerification.findMany({
        where: { userId: { in: userIds } },
        select: { id: true },
      });
      const verificationIds = verifications.map(({ id }) => id);

      await prisma.message.deleteMany({
        where: { conversationId: { in: conversationIds } },
      });
      await prisma.conversationParticipant.deleteMany({
        where: { conversationId: { in: conversationIds } },
      });
      await prisma.conversation.deleteMany({
        where: { id: { in: conversationIds } },
      });
      await prisma.verificationAttempt.deleteMany({
        where: { identityVerificationId: { in: verificationIds } },
      });
      await prisma.notification.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.emergencyContact.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.report.deleteMany({
        where: {
          OR: [
            { reporterId: { in: userIds } },
            { subjectUserId: { in: userIds } },
          ],
        },
      });
      await prisma.block.deleteMany({
        where: {
          OR: [{ blockerId: { in: userIds } }, { blockedId: { in: userIds } }],
        },
      });
      await prisma.match.deleteMany({
        where: {
          OR: [
            { creatorId: { in: userIds } },
            { participantId: { in: userIds } },
          ],
        },
      });
      await prisma.activityParticipant.deleteMany({
        where: {
          OR: [
            { activityId: { in: activityIds } },
            { userId: { in: userIds } },
          ],
        },
      });
      await prisma.activityRequest.deleteMany({
        where: {
          OR: [
            { activityId: { in: activityIds } },
            { userId: { in: userIds } },
          ],
        },
      });
      await prisma.activity.deleteMany({ where: { id: { in: activityIds } } });
      await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
      await prisma.adminAction.deleteMany({
        where: { adminId: { in: userIds } },
      });
      await prisma.authSession.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.emailVerification.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.identityVerification.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userProfile.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      expect(await prisma.user.count({ where: { id: { in: userIds } } })).toBe(
        0,
      );
    }
    if (server?.listening)
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    await prisma.$disconnect();
  });

  it("registers, signs in, joins, accepts, messages, notifies, and saves safety data", async () => {
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const password = `Flow-test-${unique}-Password!`;

    async function call<T>(
      path: string,
      options: {
        token?: string;
        method?: string;
        body?: unknown;
        cookie?: string;
      } = {},
    ): Promise<T> {
      const response = await fetch(`${baseUrl}${path}`, {
        method: options.method ?? "GET",
        headers: {
          ...(options.token
            ? { Authorization: `Bearer ${options.token}` }
            : {}),
          ...(options.cookie ? { Cookie: options.cookie } : {}),
          ...(options.body === undefined
            ? {}
            : { "Content-Type": "application/json" }),
        },
        ...(options.body === undefined
          ? {}
          : { body: JSON.stringify(options.body) }),
      });
      const envelope = (await response.json()) as Envelope<T>;
      expect(
        response.status,
        envelope.success ? "" : envelope.error.message,
      ).toBeLessThan(400);
      if (!envelope.success) throw new Error(envelope.error.message);
      return envelope.data;
    }

    async function expectPostStatus(
      path: string,
      token: string,
      expectedStatus: number,
    ) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      expect(response.status).toBe(expectedStatus);
      const envelope = (await response.json()) as Envelope<unknown>;
      expect(envelope.success).toBe(false);
    }

    async function registerAndSignIn(role: "host" | "guest") {
      const email = `${role}-${unique}@journey.invalid`;
      const username = `${role}-${unique}`.slice(0, 30);
      const registerResponse = await fetch(`${baseUrl}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: role === "host" ? "Journey Host" : "Journey Guest",
          username,
          email,
          password,
          dateOfBirth: "1990-01-01",
          country: "India",
          city: "Bengaluru",
          phone: "+919876543210",
          termsAccepted: true,
          guidelinesAccepted: true,
          privacyConsent: true,
        }),
      });
      const registerEnvelope = (await registerResponse.json()) as Envelope<{
        user: {
          id: string;
          fullName: string;
          city: string | null;
          country: string | null;
          profile: { bio: string | null; interests: string[] } | null;
        };
        accessToken: string;
      }>;
      expect(
        registerResponse.status,
        registerEnvelope.success ? "" : registerEnvelope.error.message,
      ).toBe(201);
      expect(registerEnvelope.success).toBe(true);
      if (!registerEnvelope.success)
        throw new Error(registerEnvelope.error.message);
      const registered = registerEnvelope.data;
      userIds.push(registered.user.id);
      const registrationCookie = registerResponse.headers.get("set-cookie");
      expect(registrationCookie).toContain("HttpOnly");
      expect(registrationCookie).toContain("Path=/api/auth");
      expect(registered.accessToken).toBeTruthy();
      expect(registered.user.fullName).toBe(
        role === "host" ? "Journey Host" : "Journey Guest",
      );
      expect(registered.user.city).toBe("Bengaluru");
      expect(registered.user.profile?.interests).toEqual([]);
      await prisma.$runCommandRaw({
        update: "User",
        updates: [
          {
            q: { _id: registered.user.id },
            u: { $unset: { deletedAt: "" } },
          },
        ],
      });
      const storedUser = await prisma.user.findUnique({
        where: { id: registered.user.id },
      });
      expect(storedUser?.email).toBe(email);
      expect(await argon2.verify(storedUser!.passwordHash, password)).toBe(
        true,
      );
      expect(storedUser?.emailVerifiedAt).toBeNull();
      const refreshedAfterReload = await call<{ accessToken: string }>(
        "/auth/refresh",
        {
          method: "POST",
          cookie: registrationCookie!.split(";")[0]!,
        },
      );
      await call("/auth/me", { token: refreshedAfterReload.accessToken });

      const loginResponse = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: username, password }),
      });
      const loginEnvelope = (await loginResponse.json()) as Envelope<{
        accessToken: string;
        user: { fullName: string; profile: { interests: string[] } | null };
      }>;
      expect(loginResponse.status).toBe(200);
      expect(loginEnvelope.success).toBe(true);
      if (!loginEnvelope.success) throw new Error(loginEnvelope.error.message);
      expect(loginEnvelope.data.accessToken).toBeTruthy();
      expect(loginEnvelope.data.user.fullName).toBe(
        role === "host" ? "Journey Host" : "Journey Guest",
      );
      expect(loginEnvelope.data.user.profile?.interests).toEqual([]);
      const cookieHeader = loginResponse.headers.get("set-cookie");
      expect(cookieHeader).toContain("HttpOnly");
      const refreshCookie = cookieHeader!.split(";")[0]!;
      const sessionRecord = await prisma.authSession.findFirst({
        where: { userId: registered.user.id },
      });
      await prisma.$runCommandRaw({
        update: "AuthSession",
        updates: [
          {
            q: { _id: sessionRecord!.id },
            u: { $unset: { revokedAt: "" } },
          },
        ],
      });
      const refreshed = await call<{ accessToken: string }>("/auth/refresh", {
        method: "POST",
        cookie: refreshCookie,
      });
      expect(refreshed.accessToken).toBeTruthy();
      await prisma.$transaction([
        prisma.identityVerification.update({
          where: { userId: registered.user.id },
          data: {
            provider: "integration-test",
            status: "VERIFIED",
            verifiedAt: new Date(),
          },
        }),
        prisma.user.update({
          where: { id: registered.user.id },
          data: { status: "IDENTITY_VERIFIED" },
        }),
      ]);
      return { accessToken: refreshed.accessToken, userId: registered.user.id };
    }

    const host = await registerAndSignIn("host");
    const guest = await registerAndSignIn("guest");

    const profile = await call<{ user: { fullName: string } }>("/auth/me", {
      method: "PATCH",
      token: guest.accessToken,
      body: {
        fullName: "Journey Guest Updated",
        city: "Mysuru",
        country: "India",
        bio: "Testing the profile flow.",
        interests: ["walking", "coffee"],
      },
    });
    expect(profile.user.fullName).toBe("Journey Guest Updated");

    const start = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const activity = await call<{ activity: { id: string } }>("/activities", {
      method: "POST",
      token: host.accessToken,
      body: {
        category: "Hangout/Leisure Activity",
        title: `Journey walk ${unique}`,
        description: "A friendly test walk for verifying the activity journey.",
        startsAt: start.toISOString(),
        flexibleTiming: false,
        approximateLocation: "Central Bengaluru",
        minimumParticipants: 1,
        maximumParticipants: 4,
        priceMinor: 0,
        currency: "INR",
        requirements: {},
        safetyRequirements: {},
      },
    });
    const activityId = activity.activity.id;
    activityIds.push(activityId);
    await prisma.$runCommandRaw({
      update: "Activity",
      updates: [
        {
          q: { _id: activityId },
          u: { $unset: { deletedAt: "" } },
        },
      ],
    });

    const discovery = await call<{
      items: { id: string }[];
    }>("/activities?limit=50");
    expect(discovery.items.some((item) => item.id === activityId)).toBe(true);

    await call(`/activities/${activityId}/requests`, {
      method: "POST",
      token: guest.accessToken,
      body: {
        interestReason: "I would enjoy joining this test walk.",
        suitability: "I can comfortably join a friendly walking group.",
        rulesAccepted: true,
      },
    });
    const mine = await call<{
      items: { id: string; relationship: string }[];
    }>("/activities/mine", { token: guest.accessToken });
    expect(
      mine.items.find((item) => item.id === activityId)?.relationship,
    ).toBe("REQUESTED");
    const pending = await call<{
      activity: { title: string };
      requests: {
        id: string;
        user: {
          fullName: string;
          profile: { interests: string[] } | null;
        };
      }[];
    }>(`/activities/${activityId}/requests`, { token: host.accessToken });
    expect(pending.requests).toHaveLength(1);
    expect(pending.activity.title).toBe(`Journey walk ${unique}`);
    expect(pending.requests[0]!.user.fullName).toBe("Journey Guest Updated");
    expect(pending.requests[0]!.user.profile?.interests).toEqual([
      "walking",
      "coffee",
    ]);
    const accepted = await call<{ conversationId: string }>(
      `/activities/requests/${pending.requests[0]!.id}/accept`,
      { method: "POST", token: host.accessToken, body: {} },
    );
    const joined = await call<{
      items: { id: string; relationship: string }[];
    }>("/activities/mine", { token: guest.accessToken });
    expect(
      joined.items.find((item) => item.id === activityId)?.relationship,
    ).toBe("JOINED");

    const guestConversations = await call<{
      conversations: {
        id: string;
        activity: { id: string };
        participants: { userId: string; fullName: string }[];
      }[];
    }>("/conversations", { token: guest.accessToken });
    const conversationId = guestConversations.conversations.find(
      (conversation) => conversation.activity.id === activityId,
    )?.id;
    expect(conversationId).toBeTruthy();
    expect(conversationId).toBe(accepted.conversationId);
    const guestConversation = guestConversations.conversations.find(
      (conversation) => conversation.id === conversationId,
    );
    expect(
      guestConversation?.participants.map(({ fullName }) => fullName),
    ).toContain("Journey Host");
    expect(
      guestConversation?.participants.map(({ fullName }) => fullName),
    ).toContain("Journey Guest Updated");
    await call(`/conversations/${conversationId}/messages`, {
      method: "POST",
      token: guest.accessToken,
      body: { body: "This is a persisted journey test message." },
    });
    const hostMessages = await call<{ messages: { body: string }[] }>(
      `/conversations/${conversationId}/messages`,
      { token: host.accessToken },
    );
    expect(
      hostMessages.messages.some((message) =>
        message.body.includes("journey test"),
      ),
    ).toBe(true);

    const hostNotifications = await call<{
      items: { type: string }[];
    }>("/notifications", { token: host.accessToken });
    const guestNotifications = await call<{
      items: { type: string }[];
      unreadCount: number;
    }>("/notifications", { token: guest.accessToken });
    expect(
      hostNotifications.items.some(
        (item) => item.type === "ACTIVITY_JOIN_REQUEST",
      ),
    ).toBe(true);
    expect(
      guestNotifications.items.some(
        (item) => item.type === "ACTIVITY_REQUEST_ACCEPTED",
      ),
    ).toBe(true);

    const joinedActivityCancellation = await call<{
      activity: {
        status: string;
        cancelledRequestCount: number;
        notifiedParticipantCount: number;
        cancelledMatchCount: number;
      };
    }>(`/activities/${activityId}/cancel`, {
      method: "POST",
      token: host.accessToken,
      body: {},
    });
    expect(joinedActivityCancellation.activity.status).toBe("CANCELLED");
    expect(joinedActivityCancellation.activity.notifiedParticipantCount).toBe(
      1,
    );
    expect(joinedActivityCancellation.activity.cancelledMatchCount).toBe(1);
    const cancelledMatch = await prisma.match.findUniqueOrThrow({
      where: { requestId: pending.requests[0]!.id },
      select: { status: true },
    });
    expect(cancelledMatch.status).toBe("CANCELLED");
    const participantConversationsAfterCancellation = await call<{
      conversations: { id: string }[];
    }>("/conversations", { token: guest.accessToken });
    expect(
      participantConversationsAfterCancellation.conversations.some(
        (conversation) => conversation.id === conversationId,
      ),
    ).toBe(false);
    const joinedCancellationNotification = await call<{
      items: { type: string; payload: Record<string, unknown> }[];
    }>("/notifications", { token: guest.accessToken });
    expect(
      joinedCancellationNotification.items.some(
        (item) =>
          item.type === "ACTIVITY_CANCELLED" &&
          item.payload.activityId === activityId &&
          item.payload.relationship === "JOINED",
      ),
    ).toBe(true);
    const joinedHistoryAfterCancellation = await call<{
      items: { id: string; status: string; relationship: string }[];
    }>("/activities/mine", { token: guest.accessToken });
    expect(
      joinedHistoryAfterCancellation.items.find(
        (item) => item.id === activityId,
      ),
    ).toMatchObject({ status: "CANCELLED", relationship: "JOINED" });

    const secondActivity = await call<{ activity: { id: string } }>(
      "/activities",
      {
        method: "POST",
        token: host.accessToken,
        body: {
          category: "Hangout/Leisure Activity",
          title: `Journey rejection ${unique}`,
          description: "A second friendly test activity for rejection checks.",
          startsAt: new Date(
            Date.now() + 4 * 24 * 60 * 60 * 1000,
          ).toISOString(),
          flexibleTiming: false,
          approximateLocation: "Central Bengaluru",
          minimumParticipants: 1,
          maximumParticipants: 4,
          priceMinor: 0,
          currency: "INR",
          requirements: {},
          safetyRequirements: {},
        },
      },
    );
    activityIds.push(secondActivity.activity.id);
    await call(`/activities/${secondActivity.activity.id}/requests`, {
      method: "POST",
      token: guest.accessToken,
      body: {
        interestReason: "I would also enjoy this second test activity.",
        suitability: "I can comfortably join this friendly activity.",
        rulesAccepted: true,
      },
    });
    const secondPending = await call<{ requests: { id: string }[] }>(
      `/activities/${secondActivity.activity.id}/requests`,
      { token: host.accessToken },
    );
    await call(`/activities/requests/${secondPending.requests[0]!.id}/reject`, {
      method: "POST",
      token: host.accessToken,
      body: {},
    });
    const afterVerificationRejection = await call<{
      items: { type: string; payload: Record<string, unknown> }[];
    }>("/notifications", { token: guest.accessToken });
    expect(
      afterVerificationRejection.items.some(
        (item) =>
          item.type === "ACTIVITY_REQUEST_REJECTED" &&
          item.payload.activityId === secondActivity.activity.id,
      ),
    ).toBe(true);

    const withdrawalActivity = await call<{ activity: { id: string } }>(
      "/activities",
      {
        method: "POST",
        token: host.accessToken,
        body: {
          category: "Hangout/Leisure Activity",
          title: `Journey withdrawal ${unique}`,
          description:
            "A test activity for request withdrawal and cancellation.",
          startsAt: new Date(
            Date.now() + 6 * 24 * 60 * 60 * 1000,
          ).toISOString(),
          flexibleTiming: false,
          approximateLocation: "Central Bengaluru",
          minimumParticipants: 1,
          maximumParticipants: 4,
          priceMinor: 0,
          currency: "INR",
          requirements: {},
          safetyRequirements: {},
        },
      },
    );
    activityIds.push(withdrawalActivity.activity.id);
    await expectPostStatus(
      `/activities/${withdrawalActivity.activity.id}/cancel`,
      guest.accessToken,
      403,
    );
    await call(`/activities/${withdrawalActivity.activity.id}/requests`, {
      method: "POST",
      token: guest.accessToken,
      body: {
        interestReason: "I would enjoy this test activity.",
        suitability: "I can comfortably join this activity.",
        rulesAccepted: true,
      },
    });
    const requestBeforeWithdrawal = await call<{
      items: { id: string; pendingRequestId: string | null }[];
    }>("/activities/mine", { token: guest.accessToken });
    const pendingRequestId = requestBeforeWithdrawal.items.find(
      (item) => item.id === withdrawalActivity.activity.id,
    )?.pendingRequestId;
    expect(pendingRequestId).toBeTruthy();
    await expectPostStatus(
      `/activities/requests/${pendingRequestId}/withdraw`,
      host.accessToken,
      403,
    );
    await call(`/activities/requests/${pendingRequestId}/withdraw`, {
      method: "POST",
      token: guest.accessToken,
      body: {},
    });
    const withdrawnRequest = await prisma.activityRequest.findUniqueOrThrow({
      where: { id: pendingRequestId },
      select: { status: true },
    });
    expect(withdrawnRequest.status).toBe("WITHDRAWN");
    const hostRequestsAfterWithdrawal = await call<{
      requests: { id: string }[];
    }>(`/activities/${withdrawalActivity.activity.id}/requests`, {
      token: host.accessToken,
    });
    expect(hostRequestsAfterWithdrawal.requests).toHaveLength(0);
    const withdrawalNotification = await call<{
      items: { type: string; payload: Record<string, unknown> }[];
    }>("/notifications", { token: host.accessToken });
    expect(
      withdrawalNotification.items.some(
        (item) =>
          item.type === "ACTIVITY_REQUEST_WITHDRAWN" &&
          item.payload.requestId === pendingRequestId,
      ),
    ).toBe(true);

    await call(`/activities/${withdrawalActivity.activity.id}/requests`, {
      method: "POST",
      token: guest.accessToken,
      body: {
        interestReason: "I would still enjoy this test activity.",
        suitability: "I can comfortably join this activity.",
        rulesAccepted: true,
      },
    });
    const cancellation = await call<{
      activity: { id: string; status: string; cancelledRequestCount: number };
    }>(`/activities/${withdrawalActivity.activity.id}/cancel`, {
      method: "POST",
      token: host.accessToken,
      body: {},
    });
    expect(cancellation.activity.status).toBe("CANCELLED");
    expect(cancellation.activity.cancelledRequestCount).toBe(1);
    const cancelledRequest = await prisma.activityRequest.findUniqueOrThrow({
      where: { id: pendingRequestId },
      select: { status: true },
    });
    expect(cancelledRequest.status).toBe("REJECTED");
    const cancelledInHostHistory = await call<{
      items: { id: string; status: string }[];
    }>("/activities/mine", { token: host.accessToken });
    expect(
      cancelledInHostHistory.items.find(
        (item) => item.id === withdrawalActivity.activity.id,
      )?.status,
    ).toBe("CANCELLED");
    const discoveryAfterCancellation = await call<{
      items: { id: string }[];
    }>("/activities?limit=50");
    expect(
      discoveryAfterCancellation.items.some(
        (item) => item.id === withdrawalActivity.activity.id,
      ),
    ).toBe(false);
    const cancellationNotification = await call<{
      items: { type: string; payload: Record<string, unknown> }[];
    }>("/notifications", { token: guest.accessToken });
    expect(
      cancellationNotification.items.some(
        (item) =>
          item.type === "ACTIVITY_CANCELLED" &&
          item.payload.activityId === withdrawalActivity.activity.id,
      ),
    ).toBe(true);
    const guestActivitiesAfterCancellation = await call<{
      items: { id: string }[];
    }>("/activities/mine", { token: guest.accessToken });
    expect(
      guestActivitiesAfterCancellation.items.some(
        (item) => item.id === withdrawalActivity.activity.id,
      ),
    ).toBe(false);
    await call("/notifications/read-all", {
      method: "POST",
      token: guest.accessToken,
      body: {},
    });
    const readNotifications = await call<{ unreadCount: number }>(
      "/notifications",
      { token: guest.accessToken },
    );
    expect(readNotifications.unreadCount).toBe(0);

    await call("/emergency-contact", {
      method: "PUT",
      token: guest.accessToken,
      body: { name: "Journey Contact", phone: "+919876543210" },
    });
    const contact = await call<{
      contact: { name: string; phone: string };
    }>("/emergency-contact", { token: guest.accessToken });
    expect(contact.contact).toEqual({
      name: "Journey Contact",
      phone: "+919876543210",
    });

    await call("/reports", {
      method: "POST",
      token: guest.accessToken,
      body: {
        activityId,
        reason: "UNSAFE_ACTIVITY",
        details: "Integration journey test report.",
      },
    });
    const blocked = await call<{ block: { blockedId: string } }>(
      `/users/${host.userId}/block`,
      { method: "POST", token: guest.accessToken },
    );
    expect(blocked.block.blockedId).toBe(host.userId);

    await prisma.user.update({
      where: { id: host.userId },
      data: { role: "ADMIN" },
    });
    const adminUserList = await call<{
      items: {
        id: string;
        profile: {
          bio: string | null;
          interests: string[];
          skills: string[];
          languages: string[];
        } | null;
        identityVerification: { status: string } | null;
        [key: string]: unknown;
      }[];
    }>("/admin/users?limit=100&page=1", { token: host.accessToken });
    const guestAdminRecord = adminUserList.items.find(
      (item) => item.id === guest.userId,
    );
    expect(guestAdminRecord?.profile?.bio).toBe("Testing the profile flow.");
    expect(guestAdminRecord?.profile?.interests).toEqual(["walking", "coffee"]);
    expect(guestAdminRecord?.identityVerification?.status).toBe("VERIFIED");
    expect(guestAdminRecord).not.toHaveProperty("passwordHash");
    expect(guestAdminRecord?.identityVerification).not.toHaveProperty(
      "governmentProofCiphertext",
    );
    const nonAdminUserList = await fetch(`${baseUrl}/admin/users`, {
      headers: { Authorization: `Bearer ${guest.accessToken}` },
    });
    expect(nonAdminUserList.status).toBe(403);
    await prisma.user.update({
      where: { id: guest.userId },
      data: { status: "REGISTERED" },
    });
    await prisma.identityVerification.update({
      where: { userId: guest.userId },
      data: {
        provider: "admin-review",
        status: "NOT_STARTED",
        verifiedAt: null,
        reviewReason: null,
      },
    });
    const heldActivity = await call<{
      activity: { id: string; status: string };
      heldForVerification: boolean;
    }>("/activities", {
      method: "POST",
      token: guest.accessToken,
      body: {
        category: "Hangout/Leisure Activity",
        title: "Verification-held community walk",
        description: "A relaxed public walk with a small neighborhood group.",
        startsAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        approximateLocation: "Bengaluru",
        minimumParticipants: 1,
        maximumParticipants: 4,
        priceMinor: 0,
        currency: "INR",
        requirements: {},
        safetyRequirements: {},
      },
    });
    activityIds.push(heldActivity.activity.id);
    expect(heldActivity.heldForVerification).toBe(true);
    expect(heldActivity.activity.status).toBe("HELD_VERIFICATION");
    const publicActivities = await call<{
      items: { id: string }[];
    }>("/activities?limit=50");
    expect(
      publicActivities.items.some(
        (activity) => activity.id === heldActivity.activity.id,
      ),
    ).toBe(false);
    const ownActivities = await call<{
      items: { id: string; status: string }[];
    }>("/activities/mine", { token: guest.accessToken });
    expect(
      ownActivities.items.some(
        (activity) =>
          activity.id === heldActivity.activity.id &&
          activity.status === "HELD_VERIFICATION",
      ),
    ).toBe(true);
    const holdNotifications = await call<{
      items: { type: string; payload: Record<string, unknown> }[];
    }>("/notifications", { token: guest.accessToken });
    expect(
      holdNotifications.items.some(
        (item) =>
          item.type === "ACTIVITY_HELD_FOR_VERIFICATION" &&
          item.payload.activityId === heldActivity.activity.id,
      ),
    ).toBe(true);

    const testImage = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
    async function uploadVerificationImage(
      kind: "government-proof" | "selfie",
    ) {
      const response = await fetch(
        `${baseUrl}/verification/documents/${kind}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${guest.accessToken}`,
            "Content-Type": "image/jpeg",
          },
          body: testImage,
        },
      );
      const envelope = (await response.json()) as Envelope<{
        status: string;
        submitted: boolean;
      }>;
      expect(
        response.status,
        envelope.success ? "" : envelope.error.message,
      ).toBe(200);
      if (!envelope.success) throw new Error(envelope.error.message);
      return envelope.data;
    }

    expect((await uploadVerificationImage("government-proof")).status).toBe(
      "IN_PROGRESS",
    );
    const submitted = await uploadVerificationImage("selfie");
    expect(submitted.status).toBe("PENDING");
    expect(submitted.submitted).toBe(true);
    const pendingReview = await call<{
      items: { userId: string }[];
      total: number;
    }>("/admin/verifications", { token: host.accessToken });
    expect(
      pendingReview.items.some((item) => item.userId === guest.userId),
    ).toBe(true);

    const nonAdminDocumentResponse = await fetch(
      `${baseUrl}/admin/verifications/${guest.userId}/documents/government-proof`,
      { headers: { Authorization: `Bearer ${guest.accessToken}` } },
    );
    expect(nonAdminDocumentResponse.status).toBe(403);

    const proofResponse = await fetch(
      `${baseUrl}/admin/verifications/${guest.userId}/documents/government-proof`,
      { headers: { Authorization: `Bearer ${host.accessToken}` } },
    );
    expect(proofResponse.status).toBe(200);
    expect(proofResponse.headers.get("cache-control")).toContain("no-store");
    expect(Buffer.from(await proofResponse.arrayBuffer())).toEqual(testImage);

    await call(`/admin/verifications/${guest.userId}/review`, {
      method: "POST",
      token: host.accessToken,
      body: { decision: "APPROVE", reason: "Documents match account." },
    });
    const approvedUser = await prisma.user.findUniqueOrThrow({
      where: { id: guest.userId },
      select: { status: true },
    });
    const approvedVerification =
      await prisma.identityVerification.findUniqueOrThrow({
        where: { userId: guest.userId },
      });
    expect(approvedUser.status).toBe("IDENTITY_VERIFIED");
    const releasedActivity = await prisma.activity.findUniqueOrThrow({
      where: { id: heldActivity.activity.id },
      select: { status: true },
    });
    expect(releasedActivity.status).toBe("PUBLISHED");
    const publishedActivities = await call<{
      items: { id: string; status: string }[];
    }>("/activities?limit=50");
    expect(
      publishedActivities.items.some(
        (activity) =>
          activity.id === heldActivity.activity.id &&
          activity.status === "PUBLISHED",
      ),
    ).toBe(true);
    expect(approvedVerification.status).toBe("VERIFIED");
    expect(approvedVerification.governmentProofCiphertext).toBeNull();
    expect(approvedVerification.selfieCiphertext).toBeNull();

    const afterApproval = await call<{
      items: { type: string }[];
    }>("/notifications", { token: guest.accessToken });
    expect(
      afterApproval.items.some(
        (item) => item.type === "IDENTITY_VERIFICATION_APPROVED",
      ),
    ).toBe(true);
    expect(
      afterApproval.items.some(
        (item) => item.type === "ACTIVITY_PUBLISHED_AFTER_VERIFICATION",
      ),
    ).toBe(true);

    await prisma.user.update({
      where: { id: guest.userId },
      data: { status: "REGISTERED" },
    });
    await prisma.identityVerification.update({
      where: { userId: guest.userId },
      data: { status: "NOT_STARTED", verifiedAt: null, reviewReason: null },
    });
    await uploadVerificationImage("government-proof");
    await uploadVerificationImage("selfie");
    await call(`/admin/verifications/${guest.userId}/review`, {
      method: "POST",
      token: host.accessToken,
      body: { decision: "REJECT", reason: "Selfie was not clear enough." },
    });
    const rejectedUser = await prisma.user.findUniqueOrThrow({
      where: { id: guest.userId },
      select: { status: true },
    });
    expect(rejectedUser.status).toBe("REGISTERED");
    const afterRejection = await call<{
      items: { type: string; payload: Record<string, unknown> }[];
    }>("/notifications", { token: guest.accessToken });
    expect(
      afterRejection.items.some(
        (item) =>
          item.type === "IDENTITY_VERIFICATION_REJECTED" &&
          item.payload.reason === "Selfie was not clear enough.",
      ),
    ).toBe(true);
  }, 30_000);
});
