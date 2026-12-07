import crypto from "crypto";
import bcrypt from "bcryptjs";
import { env } from "../../config/env";
import { BCRYPT_SALT_ROUNDS } from "../../config/constants";
import { ApiError } from "../../utils/ApiError";
import { logger } from "../../utils/logger";
import type { OtpProvider, SendOtpOptions, SendOtpResult, VerifyOtpInput } from "./types";

/**
 * Dev/test provider — generates a 6-digit OTP, logs it, verifies locally.
 * Never used in production unless OTP_ALLOW_MOCK_IN_PRODUCTION=true.
 */
export const mockOtpProvider: OtpProvider = {
  name: "mock",

  async sendOtp(phoneDigits: string, _options?: SendOtpOptions): Promise<SendOtpResult> {
    // channel is ignored for mock — OTP is always logged server-side.
    if (env.NODE_ENV === "production" && !env.OTP_ALLOW_MOCK_IN_PRODUCTION) {
      throw new ApiError(
        503,
        "OTP SMS is not configured. Set TWOFACTOR_API_KEY."
      );
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const sessionId = `mock_${crypto.randomUUID()}`;
    const otpHash = await bcrypt.hash(otp, BCRYPT_SALT_ROUNDS);

    logger.info(`[mock-otp] phone=+${phoneDigits} otp=${otp} session=${sessionId}`);

    return { providerSessionId: sessionId, otpHash };
  },

  async verifyOtp({ providerSessionId, otp, otpHash }: VerifyOtpInput): Promise<boolean> {
    if (!otpHash) return false;
    if (!providerSessionId.startsWith("mock_")) return false;
    return bcrypt.compare(otp, otpHash);
  },
};
