import { Router } from "express";
import {
  recordImpression,
  getEarnings,
  getAdminStats,
} from "../controllers/adController";
import { authenticate } from "../middleware/auth";
import { requireAdminKey } from "../middleware/adminKey";
import { adLimiter } from "../middleware/rateLimiter";
import { validate } from "../middleware/validate";
import {
  recordImpressionSchema,
  adminStatsQuerySchema,
} from "../schemas/adSchemas";

const router = Router();

/**
 * @swagger
 * tags:
 *   - name: Ads
 *     description: AdMob impression tracking and Call Points
 */

router.post(
  "/impressions",
  authenticate,
  adLimiter,
  validate(recordImpressionSchema),
  recordImpression
);

router.get("/earnings", authenticate, getEarnings);

router.get(
  "/admin/stats",
  requireAdminKey,
  validate(adminStatsQuerySchema, "query"),
  getAdminStats
);

export default router;
