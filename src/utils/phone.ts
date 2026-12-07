import { ApiError } from "./ApiError";

/** Digits-only E.164 without leading +. */
export function normalizePhone(raw: string): string {
  let digits = raw.trim().replace(/[\s()-]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  digits = digits.replace(/\D/g, "");

  // Common India local formats → E.164 without +
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    digits = `91${digits}`;
  }
  if (digits.startsWith("0") && digits.length === 11) {
    digits = `91${digits.slice(1)}`;
  }

  if (!/^[1-9]\d{7,14}$/.test(digits)) {
    throw new ApiError(400, "Please provide a valid phone number with country code.");
  }

  return digits;
}

/** Display / storage form with leading +. */
export function toE164(phoneDigits: string): string {
  return phoneDigits.startsWith("+") ? phoneDigits : `+${phoneDigits}`;
}
