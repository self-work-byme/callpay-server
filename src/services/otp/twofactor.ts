import { env } from "../../config/env";
import { ApiError } from "../../utils/ApiError";
import { logger } from "../../utils/logger";
import type {
  OtpProvider,
  SendOtpOptions,
  SendOtpResult,
  VerifyOtpInput,
} from "./types";

type TwoFactorResponse = {
  Status?: string;
  Details?: string;
  OTP?: string;
};

async function twoFactorGet(path: string): Promise<TwoFactorResponse> {
  const apiKey = env.TWOFACTOR_API_KEY.trim();
  if (!apiKey) {
    throw new ApiError(503, "TWOFACTOR_API_KEY is not configured.");
  }

  const url = `https://2factor.in/API/V1/${encodeURIComponent(apiKey)}${path}`;
  const res = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  let data: TwoFactorResponse = {};
  try {
    data = (await res.json()) as TwoFactorResponse;
  } catch {
    throw new ApiError(502, "OTP provider returned an invalid response.");
  }

  if (!res.ok || data.Status !== "Success") {
    logger.warn("2Factor API error", { status: res.status, data });
    throw new ApiError(
      502,
      typeof data.Details === "string" && data.Details
        ? data.Details
        : "Failed to communicate with OTP provider."
    );
  }

  return data;
}

/**
 * 2Factor.in — cheap India OTP (~₹0.15/msg). AUTOGEN + VERIFY APIs.
 *
 * Channels:
 *   - sms   → /SMS/{phone}/AUTOGEN[/{template}]      (text message)
 *   - voice → /OTPVOICE/{phone}/AUTOGEN[/{template}]  (automated voice call)
 *
 * Both channels return the same shape: { Status, Details } where Details is
 * the session id used to verify with /SMS/VERIFY/{session}/{otp}.
 * Docs: https://2factor.in / Postman collection TWDamFGh
 */
export const twoFactorOtpProvider: OtpProvider = {
  name: "twofactor",

  async sendOtp(
    phoneDigits: string,
    options?: SendOtpOptions
  ): Promise<SendOtpResult> {
    const channel = options?.channel ?? "sms";
    const template = env.OTP_TEMPLATE_NAME.trim();
    const segment = channel === "voice" ? "OTPVOICE" : "SMS";

    const path = template
      ? `/${segment}/${phoneDigits}/AUTOGEN/${encodeURIComponent(template)}`
      : `/${segment}/${phoneDigits}/AUTOGEN`;

    const data = await twoFactorGet(path);
    if (!data.Details) {
      throw new ApiError(502, "OTP provider did not return a session id.");
    }

    return { providerSessionId: data.Details };
  },

  async verifyOtp({ providerSessionId, otp }: VerifyOtpInput): Promise<boolean> {
    // 2Factor uses the same VERIFY endpoint for both SMS and voice sessions.
    const data = await twoFactorGet(
      `/SMS/VERIFY/${encodeURIComponent(providerSessionId)}/${encodeURIComponent(otp)}`
    );
    return data.Status === "Success";
  },
};
