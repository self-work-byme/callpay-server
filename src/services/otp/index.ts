import { resolveOtpProvider } from "../../config/env";
import { mockOtpProvider } from "./mock";
import { twoFactorOtpProvider } from "./twofactor";
import type { OtpProvider } from "./types";

export function getOtpProvider(): OtpProvider {
  const name = resolveOtpProvider();
  return name === "twofactor" ? twoFactorOtpProvider : mockOtpProvider;
}

export type { OtpProvider, SendOtpResult } from "./types";
