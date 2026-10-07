import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/database.js";
import { ApiError } from "../utils/errors.js";

export type AuthenticatedRequest = Request & {
  auth?: { userId: string; role: string };
};

export async function requireAuth(
  request: AuthenticatedRequest,
  _response: Response,
  next: NextFunction,
) {
  const authorization = request.header("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return next(new ApiError(401, "AUTH_REQUIRED", "Sign in to continue."));
  }

  try {
    const claims = jwt.verify(authorization.slice(7), env.JWT_ACCESS_SECRET, {
      algorithms: ["HS256"],
      issuer: "gatherwell-api",
      audience: "gatherwell-client",
    }) as jwt.JwtPayload;
    if (typeof claims.sub !== "string") {
      throw new ApiError(401, "INVALID_TOKEN", "Your session is invalid.");
    }
    const user = await prisma.user.findFirst({
      where: { id: claims.sub },
      select: { id: true, role: true, status: true, deletedAt: true },
    });
    if (!user || user.deletedAt || user.status === "SUSPENDED") {
      throw new ApiError(
        401,
        "ACCOUNT_UNAVAILABLE",
        "This account cannot access the platform.",
      );
    }
    request.auth = { userId: user.id, role: user.role };
    next();
  } catch (error) {
    if (error instanceof ApiError) return next(error);
    if (
      error instanceof jwt.JsonWebTokenError ||
      error instanceof jwt.TokenExpiredError
    ) {
      return next(
        new ApiError(
          401,
          "INVALID_TOKEN",
          "Your session is invalid or expired.",
        ),
      );
    }
    next(error);
  }
}

export function requireAdmin(
  request: AuthenticatedRequest,
  _response: Response,
  next: NextFunction,
) {
  if (request.auth?.role !== "ADMIN") {
    return next(
      new ApiError(403, "ADMIN_REQUIRED", "Administrator access is required."),
    );
  }
  next();
}
