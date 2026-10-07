import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/errors.js";

export const notFoundHandler: RequestHandler = (_request, _response, next) => {
  next(new ApiError(404, "NOT_FOUND", "The requested resource was not found."));
};

export const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  _next,
) => {
  if (
    error instanceof Error &&
    "type" in error &&
    error.type === "entity.too.large"
  ) {
    response.status(413).json({
      success: false,
      data: null,
      error: {
        code: "UPLOAD_TOO_LARGE",
        message: "Each verification image must be no larger than 3 MB.",
      },
    });
    return;
  }
  if (error instanceof ZodError) {
    response.status(400).json({
      success: false,
      data: null,
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check the submitted fields.",
      },
    });
    return;
  }
  if (error instanceof ApiError) {
    response.status(error.statusCode).json({
      success: false,
      data: null,
      error: { code: error.code, message: error.message },
    });
    return;
  }
  console.error("Unhandled API error", error);
  response.status(500).json({
    success: false,
    data: null,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected server error occurred.",
    },
  });
};
