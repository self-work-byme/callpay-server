import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";

export function requireAdminKey(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const configured = env.ADMIN_KEY;
  if (!configured) {
    next(new ApiError(503, "Admin access is not configured (ADMIN_KEY missing)."));
    return;
  }

  const provided = req.headers["x-admin-key"] || req.query.key;
  if (typeof provided !== "string" || provided.length === 0) {
    next(new ApiError(401, "Admin key required."));
    return;
  }

  const a = Buffer.from(provided);
  const b = Buffer.from(configured);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    next(new ApiError(401, "Invalid admin key."));
    return;
  }

  next();
}
