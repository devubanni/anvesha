import argon2 from "argon2";
import { Prisma } from "@prisma/client";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/database.js";
import {
  encryptSensitiveValue,
  hashToken,
  newOpaqueToken,
  withDecryptedProfilePicture,
} from "../utils/crypto.js";
import { ApiError } from "../utils/errors.js";

const refreshCookieName = "anvesha_refresh";
const authenticatedUserSelect = {
  id: true,
  email: true,
  username: true,
  fullName: true,
  city: true,
  country: true,
  status: true,
  role: true,
  profile: {
    select: {
      bio: true,
      interests: true,
      profilePictureCiphertext: true,
      reliabilityScore: true,
      completedActivityCount: true,
    },
  },
} satisfies Prisma.UserSelect;

export async function registerAccount(input: {
  email: string;
  username: string;
  fullName: string;
  password: string;
  dateOfBirth: Date;
  country: string;
  city: string;
  phone: string;
}) {
  const latestEligibleBirth = new Date();
  latestEligibleBirth.setFullYear(
    latestEligibleBirth.getFullYear() - env.AGE_OF_MAJORITY,
  );
  if (input.dateOfBirth > latestEligibleBirth) {
    throw new ApiError(
      400,
      "AGE_REQUIREMENT_NOT_MET",
      "Your account is not eligible to participate under the configured age requirement.",
    );
  }
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });

  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          username: input.username,
          fullName: input.fullName,
          passwordHash,
          dateOfBirth: input.dateOfBirth,
          country: input.country,
          city: input.city,
          phoneCiphertext: protectPhone(input.phone),
          deletedAt: null,
          profile: { create: {} },
          identityVerification: {
            create: {
              provider: env.VERIFICATION_PROVIDER,
              status: "NOT_STARTED",
            },
          },
        },
        select: authenticatedUserSelect,
      });
      await tx.auditLog.create({
        data: {
          actorId: created.id,
          action: "USER_REGISTERED",
          targetType: "USER",
          targetId: created.id,
          metadata: { emailVerificationRequired: false },
        },
      });
      return created;
    });
    const session = await createSession(user.id, user.role);
    return {
      user: toAuthenticatedUser(user),
      ...session,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new ApiError(
        409,
        "ACCOUNT_ALREADY_EXISTS",
        "That email address or username is already registered.",
      );
    }
    throw error;
  }
}

export async function verifyEmail(token: string) {
  const tokenHash = hashToken(token);
  const verification = await prisma.emailVerification.findUnique({
    where: { tokenHash },
  });
  if (
    !verification ||
    verification.consumedAt ||
    verification.expiresAt <= new Date()
  ) {
    throw new ApiError(
      400,
      "VERIFICATION_TOKEN_INVALID",
      "This email verification link is invalid or expired.",
    );
  }
  return prisma.$transaction(async (tx) => {
    const consumed = await tx.emailVerification.updateMany({
      where: {
        id: verification.id,
        OR: [{ consumedAt: null }, { consumedAt: { isSet: false } }],
        expiresAt: { gt: new Date() },
      },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) {
      throw new ApiError(
        400,
        "VERIFICATION_TOKEN_INVALID",
        "This email verification link is invalid or expired.",
      );
    }
    const user = await tx.user.update({
      where: { id: verification.userId },
      data: { emailVerifiedAt: new Date(), status: "EMAIL_VERIFIED" },
      select: { id: true, email: true, username: true, status: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "EMAIL_VERIFIED",
        targetType: "USER",
        targetId: user.id,
        metadata: {},
      },
    });
    return user;
  });
}

export async function loginAccount(
  identifier: string,
  password: string,
  deviceLabel?: string,
) {
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: identifier.toLowerCase() }, { username: identifier }],
    },
    select: {
      ...authenticatedUserSelect,
      passwordHash: true,
      deletedAt: true,
      suspensionReason: true,
    },
  });
  if (
    !user ||
    (user.deletedAt !== null && user.deletedAt !== undefined) ||
    !(await argon2.verify(user.passwordHash, password))
  ) {
    throw new ApiError(
      401,
      "INVALID_CREDENTIALS",
      "Email, username, or password is incorrect.",
    );
  }
  if (user.status === "SUSPENDED") {
    throw new ApiError(
      403,
      "ACCOUNT_SUSPENDED",
      user.suspensionReason
        ? `This account is suspended. Reason: ${user.suspensionReason}`
        : "This account is suspended. Contact support for more information.",
    );
  }
  const { accessToken, refreshToken } = await createSession(
    user.id,
    user.role,
    deviceLabel,
  );
  return {
    user: toAuthenticatedUser(user),
    accessToken,
    refreshToken,
  };
}

export async function requestPasswordReset(email: string) {
  if (env.NODE_ENV !== "development") {
    throw new ApiError(
      503,
      "PASSWORD_RESET_UNAVAILABLE",
      "Password reset email delivery is not configured.",
    );
  }

  const user = await prisma.user.findFirst({
    where: {
      email: email.toLowerCase(),
      status: { not: "SUSPENDED" },
      OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
    },
    select: { id: true },
  });
  if (!user) return { resetToken: undefined };

  const resetToken = newOpaqueToken();
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: {
        userId: user.id,
        OR: [{ consumedAt: null }, { consumedAt: { isSet: false } }],
      },
      data: { consumedAt: now },
    });
    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(resetToken),
        expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
      },
    });
  });
  return { resetToken };
}

export async function resetPassword(token: string, password: string) {
  const passwordResetToken = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { id: true, status: true, deletedAt: true } } },
  });
  const now = new Date();
  if (
    !passwordResetToken ||
    passwordResetToken.consumedAt ||
    passwordResetToken.expiresAt <= now ||
    passwordResetToken.user.status === "SUSPENDED" ||
    passwordResetToken.user.deletedAt
  ) {
    throw new ApiError(
      400,
      "PASSWORD_RESET_TOKEN_INVALID",
      "This password reset link is invalid or expired.",
    );
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
  });
  await prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetToken.updateMany({
      where: {
        id: passwordResetToken.id,
        OR: [{ consumedAt: null }, { consumedAt: { isSet: false } }],
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      throw new ApiError(
        400,
        "PASSWORD_RESET_TOKEN_INVALID",
        "This password reset link is invalid or expired.",
      );
    }
    await tx.user.update({
      where: { id: passwordResetToken.user.id },
      data: { passwordHash },
    });
    await tx.authSession.updateMany({
      where: {
        userId: passwordResetToken.user.id,
        OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }],
      },
      data: { revokedAt: now },
    });
    await tx.auditLog.create({
      data: {
        actorId: passwordResetToken.user.id,
        action: "PASSWORD_RESET_COMPLETED",
        targetType: "USER",
        targetId: passwordResetToken.user.id,
        metadata: {},
      },
    });
  });
}

function toAuthenticatedUser(
  user: Prisma.UserGetPayload<{ select: typeof authenticatedUserSelect }>,
) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    fullName: user.fullName,
    city: user.city,
    country: user.country,
    status: user.status,
    role: user.role,
    profile: user.profile ? withDecryptedProfilePicture(user.profile) : null,
  };
}

export async function rotateRefreshToken(token: string) {
  const tokenHash = hashToken(token);
  const session = await prisma.authSession.findUnique({
    where: { refreshTokenHash: tokenHash },
    include: { user: true },
  });
  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    session.user.status === "SUSPENDED"
  ) {
    throw new ApiError(
      401,
      "REFRESH_TOKEN_INVALID",
      "Your session has expired. Please sign in again.",
    );
  }
  const refreshToken = newOpaqueToken();
  const expiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );
  const rotated = await prisma.$transaction(async (tx) => {
    const changed = await tx.authSession.updateMany({
      where: {
        id: session.id,
        refreshTokenHash: tokenHash,
        OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }],
        expiresAt: { gt: new Date() },
      },
      data: { refreshTokenHash: hashToken(refreshToken), expiresAt },
    });
    if (changed.count === 1) {
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: "AUTH_SESSION_REFRESHED",
          targetType: "AUTH_SESSION",
          targetId: session.id,
          metadata: {},
        },
      });
    }
    return changed;
  });
  if (rotated.count !== 1) {
    throw new ApiError(
      401,
      "REFRESH_TOKEN_INVALID",
      "Your session has expired. Please sign in again.",
    );
  }
  return {
    userId: session.user.id,
    role: session.user.role,
    accessToken: createAccessToken(session.user.id, session.user.role),
    refreshToken,
  };
}

export async function revokeRefreshToken(token: string) {
  const session = await prisma.authSession.findUnique({
    where: { refreshTokenHash: hashToken(token) },
    select: { id: true, userId: true },
  });
  if (!session) return;
  await prisma.$transaction(async (tx) => {
    const revoked = await tx.authSession.updateMany({
      where: {
        id: session.id,
        OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }],
      },
      data: { revokedAt: new Date() },
    });
    if (revoked.count === 1) {
      await tx.auditLog.create({
        data: {
          actorId: session.userId,
          action: "AUTH_SESSION_REVOKED",
          targetType: "AUTH_SESSION",
          targetId: session.id,
          metadata: {},
        },
      });
    }
  });
}

export function setRefreshCookie(
  response: import("express").Response,
  token: string,
) {
  response.cookie(refreshCookieName, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearRefreshCookie(response: import("express").Response) {
  response.clearCookie(refreshCookieName, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
  });
}

export { refreshCookieName };

async function createSession(
  userId: string,
  role: string,
  deviceLabel?: string,
) {
  const refreshToken = newOpaqueToken();
  await prisma.$transaction(async (tx) => {
    const session = await tx.authSession.create({
      data: {
        userId,
        refreshTokenHash: hashToken(refreshToken),
        deviceLabel,
        revokedAt: null,
        expiresAt: new Date(
          Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
        ),
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "AUTH_SESSION_CREATED",
        targetType: "AUTH_SESSION",
        targetId: session.id,
        metadata: {},
      },
    });
  });
  return { accessToken: createAccessToken(userId, role), refreshToken };
}

function createAccessToken(userId: string, role: string) {
  return jwt.sign({ role }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: "anvesha-api",
    audience: "anvesha-client",
  });
}

function protectPhone(phone: string) {
  return encryptSensitiveValue(phone);
}

function isUniqueConstraintError(error: unknown): error is { code: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}
