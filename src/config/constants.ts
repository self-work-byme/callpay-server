export const JWT_ACCESS_EXPIRY = "15m" as const;
export const JWT_REFRESH_EXPIRY = "7d" as const;

export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const RATE_LIMIT_MAX_REQUESTS = 200;
export const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const AUTH_RATE_LIMIT_MAX_REQUESTS = 20;

export const AD_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
export const AD_RATE_LIMIT_MAX_REQUESTS = 120;
export const AD_MAX_PAID_EVENTS_PER_HOUR = 60;
export const AD_MAX_VALUE_USD = 5;

/** Call Points: 1 USD of AdMob revenue → 100,000 points */
export const POINTS_PER_USD = 100_000;

export const BCRYPT_SALT_ROUNDS = 12;

export const REFRESH_TOKEN_COOKIE = "refreshToken";
export const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export const AD_PLACEMENTS = [
  "dialer",
  "contacts",
  "call_logs",
  "add_contact",
  "contact_detail",
  "in_call_top",
  "in_call_bottom",
] as const;

export type AdPlacement = (typeof AD_PLACEMENTS)[number];
