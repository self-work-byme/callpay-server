import { z } from "zod";

const phoneField = z
  .string()
  .trim()
  .min(8, "Phone number is required")
  .max(20, "Phone number is too long");

const nameField = z
  .string()
  .trim()
  .min(1, "Required")
  .max(50)
  .regex(/^[a-zA-Z\s'-]+$/, "Name contains invalid characters");

export const sendOtpSchema = z.object({
  phone: phoneField,
  purpose: z.enum(["register", "login"]),
  channel: z.enum(["sms", "voice"]).default("sms"),
});

export const verifyOtpSchema = z
  .object({
    phone: phoneField,
    otp: z
      .string()
      .trim()
      .regex(/^\d{4,8}$/, "OTP must be 4–8 digits"),
    purpose: z.enum(["register", "login"]),
    firstName: nameField.optional(),
    lastName: nameField.optional(),
    email: z.string().trim().email("Please provide a valid email").optional(),
    location: z.string().trim().min(1).max(100).optional(),
    age: z.coerce.number().int().min(13).max(120).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.purpose !== "register") return;

    if (!data.firstName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "First name is required",
        path: ["firstName"],
      });
    }
    if (!data.lastName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Last name is required",
        path: ["lastName"],
      });
    }
    if (!data.email) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Email is required",
        path: ["email"],
      });
    }
    if (!data.location) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Location is required",
        path: ["location"],
      });
    }
    if (data.age === undefined || data.age === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Age is required",
        path: ["age"],
      });
    }
  });

export const passwordLoginSchema = z
  .object({
    email: z.string().trim().email().optional(),
    phone: phoneField.optional(),
    password: z.string().min(1, "Password is required"),
  })
  .superRefine((data, ctx) => {
    if (!data.email && !data.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Either email or phone is required",
      });
    }
  });

export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type PasswordLoginInput = z.infer<typeof passwordLoginSchema>;
