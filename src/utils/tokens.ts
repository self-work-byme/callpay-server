import jwt from "jsonwebtoken";
import type { Types } from "mongoose";
import { JWT_ACCESS_EXPIRY, JWT_REFRESH_EXPIRY } from "../config/constants";
import { env } from "../config/env";

export type JwtPayload = { id: string };

export function generateAccessToken(userId: Types.ObjectId | string): string {
  return jwt.sign({ id: String(userId) }, env.JWT_SECRET, {
    expiresIn: JWT_ACCESS_EXPIRY,
  });
}

export function generateRefreshToken(userId: Types.ObjectId | string): string {
  return jwt.sign({ id: String(userId) }, env.JWT_REFRESH_SECRET, {
    expiresIn: JWT_REFRESH_EXPIRY,
  });
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}

export function verifyRefreshToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtPayload;
}
