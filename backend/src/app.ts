import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import type { Request, Response } from "express";
import { env } from "./config/env.js";
import { adminRouter } from "./routes/admin.js";
import { activitiesRouter } from "./routes/activities.js";
import { authRouter } from "./routes/auth.js";
import { messagingRouter } from "./routes/messaging.js";
import { notificationsRouter } from "./routes/notifications.js";
import { locationsRouter } from "./routes/locations.js";
import { safetyRouter } from "./routes/safety.js";
import { verificationRouter } from "./routes/verification.js";
import { errorHandler, notFoundHandler } from "./middleware/errors.js";

export const app = express();

const rateLimitHandler = (_request: Request, response: Response) => {
  response.status(429).json({
    success: false,
    data: null,
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please wait before trying again.",
    },
  });
};

app.disable("x-powered-by");
app.set("trust proxy", env.NODE_ENV === "production" ? 1 : false);
app.use(helmet());
app.use(
  cors({
    origin: env.FRONTEND_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json({ limit: "1mb", strict: true }));
app.use(cookieParser());
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 1200,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: rateLimitHandler,
  }),
);
app.use(
  [
    "/api/auth/register",
    "/api/auth/verify-email",
    "/api/auth/login",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
  ],
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 12,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: rateLimitHandler,
  }),
);

app.get("/api/health", (_request, response) => {
  response.json({
    success: true,
    data: {
      status: "ok",
      mode: env.NODE_ENV,
      verificationMode: "ADMIN_REVIEW",
      paymentMode:
        env.PAYMENT_PROVIDER === "mock" && env.NODE_ENV === "development"
          ? "DEVELOPMENT_ONLY"
          : "UNCONFIGURED",
      callingMode:
        env.CALLING_PROVIDER === "mock" && env.NODE_ENV === "development"
          ? "DEVELOPMENT_ONLY"
          : "UNCONFIGURED",
      mapMode:
        env.MAP_PROVIDER === "mock" && env.NODE_ENV === "development"
          ? "DEVELOPMENT_ONLY"
          : "UNCONFIGURED",
    },
    error: null,
  });
});
app.use("/api/auth", authRouter);
app.use("/api/activities", activitiesRouter);
app.use("/api/conversations", messagingRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api", locationsRouter);
app.use("/api/verification", verificationRouter);
app.use("/api", safetyRouter);
app.use("/api/admin", adminRouter);
app.use(notFoundHandler);
app.use(errorHandler);
