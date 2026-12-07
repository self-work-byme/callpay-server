import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5001),
  MONGO: z.string().min(1, "MONGO connection string is required"),

  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),

  ALLOWED_ORIGINS: z.string().default("*"),
  ENABLE_DEMO_LOGIN: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  ADMIN_KEY: z.string().min(16).optional(),
  LOG_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).optional(),

  // 2Factor.in OTP (India). Leave empty to use mock provider in non-production.
  TWOFACTOR_API_KEY: z.string().optional().default(""),
  OTP_PROVIDER: z.enum(["auto", "twofactor", "mock"]).default("auto"),
  OTP_TEMPLATE_NAME: z.string().optional().default(""),
  OTP_EXPIRY_MINUTES: z.coerce.number().int().positive().default(10),
  OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().positive().default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  OTP_MAX_SENDS_PER_HOUR: z.coerce.number().int().positive().default(5),
  // When mock: OTP is logged server-side. In production mock is rejected unless forced.
  OTP_ALLOW_MOCK_IN_PRODUCTION: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
    .join("\n");
  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

export const env = parsed.data;

export type Env = typeof env;

export function resolveOtpProvider(): "twofactor" | "mock" {
  if (env.OTP_PROVIDER === "twofactor") return "twofactor";
  if (env.OTP_PROVIDER === "mock") return "mock";
  // auto
  return env.TWOFACTOR_API_KEY.trim().length > 0 ? "twofactor" : "mock";
}
