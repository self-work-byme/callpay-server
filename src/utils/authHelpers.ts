import type { CookieOptions } from "express";
import { COOKIE_MAX_AGE, REFRESH_TOKEN_COOKIE } from "../config/constants";
import { env } from "../config/env";
import type { IUser } from "../models/User";

export const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict",
  maxAge: COOKIE_MAX_AGE,
};

export { REFRESH_TOKEN_COOKIE };

export function serializeUser(user: IUser) {
  return {
    id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    location: user.location,
    age: user.age ?? null,
    phoneVerified: Boolean(user.phoneVerified),
    pointsBalance: user.pointsBalance || 0,
    lifetimePoints: user.lifetimePoints || 0,
    lifetimeRevenueMicros: user.lifetimeRevenueMicros || 0,
    lifetimeRevenueCurrency: user.lifetimeRevenueCurrency || "USD",
    createdAt: user.createdAt,
  };
}
