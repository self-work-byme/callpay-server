import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../utils/tokens";
import { ApiError } from "../utils/ApiError";
import { User } from "../models/User";

export type AuthUser = { id: string; email?: string; phone?: string };

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new ApiError(401, "Access denied. No token provided.");
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      throw new ApiError(401, "Access denied. No token provided.");
    }

    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) {
      throw new ApiError(401, "User not found or account deactivated.");
    }

    req.user = {
      id: String(user._id),
      email: user.email ?? undefined,
      phone: user.phone ?? undefined,
    };
    next();
  } catch (error) {
    const err = error as { name?: string };
    if (err.name === "JsonWebTokenError") {
      next(new ApiError(401, "Invalid token."));
      return;
    }
    if (err.name === "TokenExpiredError") {
      next(new ApiError(401, "Token expired."));
      return;
    }
    next(error as Error);
  }
}
