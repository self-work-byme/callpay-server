export type OtpProviderName = "twofactor" | "mock";

/** Delivery channel for the OTP. */
export type OtpChannel = "sms" | "voice";

export type SendOtpResult = {
  providerSessionId: string;
  /** Present only for mock provider */
  otpHash?: string;
};

export type SendOtpOptions = {
  channel?: OtpChannel;
};

export type VerifyOtpInput = {
  providerSessionId: string;
  otp: string;
  otpHash?: string | null;
};

export interface OtpProvider {
  name: OtpProviderName;
  sendOtp(phoneDigits: string, options?: SendOtpOptions): Promise<SendOtpResult>;
  verifyOtp(input: VerifyOtpInput): Promise<boolean>;
}
