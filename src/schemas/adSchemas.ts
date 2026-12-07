import { z } from "zod";
import { AD_PLACEMENTS } from "../config/constants";

export const recordImpressionSchema = z.object({
  clientEventId: z
    .string()
    .trim()
    .min(1, "clientEventId is required")
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, "clientEventId contains invalid characters"),
  placement: z.enum(AD_PLACEMENTS),
  adUnitId: z.string().trim().min(1).max(128),
  platform: z.enum(["ios", "android", "web", "unknown"]).optional().default("unknown"),
  eventType: z.enum(["impression", "paid"]),
  value: z.number().min(0).optional().default(0),
  currencyCode: z.string().trim().length(3).optional().default("USD"),
  precision: z.number().int().min(0).max(3).optional().default(0),
  deviceInfo: z
    .object({
      osVersion: z.string().max(64).optional(),
      appVersion: z.string().max(32).optional(),
    })
    .optional(),
});

export const adminStatsQuerySchema = z.object({
  since: z.string().optional(),
});

export type RecordImpressionInput = z.infer<typeof recordImpressionSchema>;
