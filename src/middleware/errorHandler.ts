import type { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError";
import { logger } from "../utils/logger";
import { env } from "../config/env";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  let statusCode = 500;
  let message = "Internal server error";
  let isOperational = false;
  let name = "Error";

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    message = err.message;
    isOperational = true;
    name = "ApiError";
  } else if (err && typeof err === "object") {
    const e = err as {
      statusCode?: number;
      message?: string;
      name?: string;
      code?: number;
      errors?: Record<string, { message: string }>;
      keyValue?: Record<string, unknown>;
      stack?: string;
      isOperational?: boolean;
    };
    name = e.name || "Error";
    if (typeof e.statusCode === "number") statusCode = e.statusCode;
    if (typeof e.message === "string") message = e.message;
    isOperational = Boolean(e.isOperational) || statusCode < 500;

    if (e.name === "ValidationError" && e.errors) {
      statusCode = 400;
      message = Object.values(e.errors)
        .map((x) => x.message)
        .join(", ");
      isOperational = true;
    }

    if (e.code === 11000) {
      statusCode = 409;
      const field = e.keyValue ? Object.keys(e.keyValue).join(", ") : "field";
      message = `Duplicate value for: ${field}. Please use another value.`;
      isOperational = true;
    }

    if (e.name === "CastError") {
      statusCode = 400;
      message = "Invalid resource ID format.";
      isOperational = true;
    }

    const logMeta = {
      statusCode,
      method: req.method,
      url: req.originalUrl,
      ip: req.ip,
      userId: req.user?.id,
      ...(isOperational ? {} : { stack: e.stack }),
    };

    if (isOperational) {
      logger.warn(`${name}: ${message}`, logMeta);
    } else {
      logger.error(`${name}: ${e.message || message}`, logMeta);
    }
  }

  if (env.NODE_ENV === "production" && statusCode === 500) {
    message = "Internal server error";
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
}
