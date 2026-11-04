import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import {
  clearRefreshCookie,
  loginAccount,
  refreshCookieName,
  registerAccount,
  requestPasswordReset,
  resetPassword,
  revokeRefreshToken,
  rotateRefreshToken,
  setRefreshCookie,
  verifyEmail,
} from "../services/auth.js";
import { ApiError } from "../utils/errors.js";
import { success } from "../utils/responses.js";
import {
  encryptSensitiveValue,
  withDecryptedProfilePicture,
} from "../utils/crypto.js";

export const authRouter = Router();

const dateOfBirthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a four-digit year in YYYY-MM-DD format.")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Enter a valid date.")
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_.-]+$/),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  dateOfBirth: dateOfBirthSchema,
  country: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(30),
  termsAccepted: z.literal(true),
  guidelinesAccepted: z.literal(true),
  privacyConsent: z.literal(true),
});

authRouter.post("/register", async (request, response, next) => {
  try {
    const input = registerSchema.parse(request.body);
    const result = await registerAccount(input);
    setRefreshCookie(response, result.refreshToken);
    success(
      response,
      {
        user: result.user,
        accessToken: result.accessToken,
      },
      201,
    );
  } catch (error) {
    next(error);
  }
});

authRouter.post("/verify-email", async (request, response, next) => {
  try {
    const { token } = z
      .object({ token: z.string().min(20).max(200) })
      .parse(request.body);
    success(response, { user: await verifyEmail(token) });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", async (request, response, next) => {
  try {
    const credentials = z
      .object({
        identifier: z.string().trim().min(1).max(254).optional(),
        email: z.string().email().optional(),
        password: z.string().min(1).max(128),
        deviceLabel: z.string().max(120).optional(),
      })
      .refine((input) => input.identifier || input.email, {
        path: ["identifier"],
        message: "Enter your email address or username.",
      })
      .parse(request.body);
    const identifier = credentials.identifier ?? credentials.email;
    if (!identifier) {
      throw new ApiError(
        400,
        "LOGIN_IDENTIFIER_REQUIRED",
        "Enter your email address or username.",
      );
    }
    const { password, deviceLabel } = credentials;
    const result = await loginAccount(identifier, password, deviceLabel);
    setRefreshCookie(response, result.refreshToken);
    success(response, { user: result.user, accessToken: result.accessToken });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/forgot-password", async (request, response, next) => {
  try {
    const { email } = z
      .object({ email: z.string().trim().email().max(254) })
      .parse(request.body);
    const result = await requestPasswordReset(email);
    success(response, {
      notice:
        "If an eligible account exists, password reset instructions are ready.",
      ...(result.resetToken ? { resetToken: result.resetToken } : {}),
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/reset-password", async (request, response, next) => {
  try {
    const { token, password } = z
      .object({
        token: z.string().min(20).max(200),
        password: z.string().min(12).max(128),
      })
      .parse(request.body);
    await resetPassword(token, password);
    success(response, { passwordReset: true });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/refresh", async (request, response, next) => {
  try {
    const refreshToken = request.cookies?.[refreshCookieName];
    if (typeof refreshToken !== "string") {
      throw new ApiError(
        401,
        "REFRESH_TOKEN_REQUIRED",
        "Your session has expired. Please sign in again.",
      );
    }
    const result = await rotateRefreshToken(refreshToken);
    setRefreshCookie(response, result.refreshToken);
    success(response, { accessToken: result.accessToken });
  } catch (error) {
    clearRefreshCookie(response);
    next(error);
  }
});

authRouter.post("/logout", async (request, response, next) => {
  try {
    const refreshToken = request.cookies?.[refreshCookieName];
    if (typeof refreshToken === "string")
      await revokeRefreshToken(refreshToken);
    clearRefreshCookie(response);
    success(response, { loggedOut: true });
  } catch (error) {
    next(error);
  }
});

authRouter.get(
  "/me",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: request.auth!.userId },
        select: {
          id: true,
          email: true,
          username: true,
          fullName: true,
          city: true,
          country: true,
          status: true,
          role: true,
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
              cancellationRate: true,
            },
          },
        },
      });
      if (!user)
        throw new ApiError(
          404,
          "USER_NOT_FOUND",
          "User profile was not found.",
        );

      success(response, {
        user: {
          ...user,
          profile: user.profile
            ? withDecryptedProfilePicture(user.profile)
            : null,
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

authRouter.patch(
  "/me",
  requireAuth,
  async (request: AuthenticatedRequest, response, next) => {
    try {
      const input = z
        .object({
          fullName: z.string().trim().min(2).max(100),
          city: z.string().trim().min(2).max(100),
          country: z.string().trim().min(2).max(80),
          bio: z.string().trim().max(500),
          interests: z.array(z.string().trim().min(1).max(40)).max(20),
          profilePicture: z
            .string()
            .max(420_000)
            .refine(isValidProfilePicture, "Choose a valid image under 300 KB.")
            .nullable()
            .optional(),
        })
        .parse(request.body);
      const user = await prisma.$transaction(async (tx) => {
        const updated = await tx.user.update({
          where: { id: request.auth!.userId },
          data: {
            fullName: input.fullName,
            city: input.city,
            country: input.country,
          },
          select: {
            id: true,
            email: true,
            username: true,
            fullName: true,
            city: true,
            country: true,
            status: true,
          },
        });
        const profile = await tx.userProfile.upsert({
          where: { userId: request.auth!.userId },
          create: {
            userId: request.auth!.userId,
            bio: input.bio,
            interests: input.interests,
            ...(input.profilePicture !== undefined
              ? {
                  profilePictureCiphertext: input.profilePicture
                    ? encryptSensitiveValue(input.profilePicture)
                    : null,
                }
              : {}),
          },
          update: {
            bio: input.bio,
            interests: input.interests,
            ...(input.profilePicture !== undefined
              ? {
                  profilePictureCiphertext: input.profilePicture
                    ? encryptSensitiveValue(input.profilePicture)
                    : null,
                }
              : {}),
          },
          select: {
            bio: true,
            interests: true,
            profilePictureCiphertext: true,
            reliabilityScore: true,
            completedActivityCount: true,
          },
        });
        return {
          ...updated,
          profile: withDecryptedProfilePicture(profile),
        };
      });
      success(response, { user });
    } catch (error) {
      next(error);
    }
  },
);

function isValidProfilePicture(dataUrl: string): boolean {
  const match =
    /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      dataUrl,
    );
  if (!match) return false;
  const encoded = match[1];
  const image = Buffer.from(encoded, "base64");
  return (
    image.length > 0 &&
    image.length <= 300 * 1024 &&
    image.toString("base64") === encoded
  );
}
