import type { Response } from "express";

export function success<T>(response: Response, data: T, status = 200) {
  return response.status(status).json({ success: true, data, error: null });
}
