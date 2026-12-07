import { Router, type Request, type Response, type NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { validate } from "../middleware/validate";
import { requireAdminKey } from "../middleware/adminKey";
import { logger } from "../utils/logger";
import { LogEntry } from "../models/LogEntry";

const router = Router();

const clientLogLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many log reports, please try again later.",
  },
});

const clientLogSchema = z.object({
  level: z.enum(["debug", "info", "warn", "error"]).optional().default("error"),
  scope: z.string().max(100).optional(),
  message: z.string().min(1).max(2000),
  stack: z.string().max(8000).optional(),
  context: z.unknown().optional(),
  platform: z.string().max(20).optional(),
  platformVersion: z.string().max(20).optional(),
  timestamp: z.string().datetime().optional(),
});

router.post(
  "/client",
  clientLogLimiter,
  validate(clientLogSchema),
  (req: Request, res: Response) => {
    const body = req.body as z.infer<typeof clientLogSchema>;
    const level = body.level || "error";
    logger[level](`[client${body.scope ? `:${body.scope}` : ""}] ${body.message}`, {
      source: "client",
      scope: body.scope,
      stack: body.stack,
      context: body.context,
      platform: body.platform,
      platformVersion: body.platformVersion,
      clientTimestamp: body.timestamp,
      ip: req.ip,
    });
    res.status(202).json({ success: true });
  }
);

const listSchema = z.object({
  level: z.enum(["debug", "info", "warn", "error"]).optional(),
  source: z.enum(["server", "client"]).optional(),
  search: z.string().max(200).optional(),
  scope: z.string().max(100).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

router.get(
  "/",
  requireAdminKey,
  validate(listSchema, "query"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = req.query as unknown as z.infer<typeof listSchema>;
      const page = q.page || 1;
      const limit = Math.min(q.limit || 50, 200);

      const filter: Record<string, unknown> = {};
      if (q.level) filter.level = q.level;
      if (q.source) filter.source = q.source;
      if (q.scope) filter.scope = q.scope;
      if (q.from || q.to) {
        const createdAt: Record<string, Date> = {};
        if (q.from) createdAt.$gte = new Date(q.from);
        if (q.to) createdAt.$lte = new Date(q.to);
        filter.createdAt = createdAt;
      }
      if (q.search) {
        const escaped = q.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.message = { $regex: escaped, $options: "i" };
      }

      const [items, total] = await Promise.all([
        LogEntry.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        LogEntry.countDocuments(filter),
      ]);

      res.json({
        success: true,
        data: {
          items,
          total,
          page,
          pages: Math.ceil(total / limit) || 1,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get("/stats", requireAdminKey, async (_req, res, next) => {
  try {
    const now = Date.now();
    const dayAgo = new Date(now - 24 * 3600 * 1000);
    const weekAgo = new Date(now - 7 * 24 * 3600 * 1000);

    const [byLevel, bySource, topScopes, timeline, last24h, total] = await Promise.all([
      LogEntry.aggregate([{ $group: { _id: "$level", count: { $sum: 1 } } }]),
      LogEntry.aggregate([{ $group: { _id: "$source", count: { $sum: 1 } } }]),
      LogEntry.aggregate([
        { $match: { scope: { $nin: [null, ""] } } },
        { $group: { _id: "$scope", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      LogEntry.aggregate([
        { $match: { createdAt: { $gte: weekAgo } } },
        {
          $group: {
            _id: { $dateTrunc: { date: "$createdAt", unit: "hour" } },
            errors: { $sum: { $cond: [{ $eq: ["$level", "error"] }, 1, 0] } },
            warnings: { $sum: { $cond: [{ $eq: ["$level", "warn"] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      LogEntry.countDocuments({ createdAt: { $gte: dayAgo } }),
      LogEntry.estimatedDocumentCount(),
    ]);

    res.json({
      success: true,
      data: {
        total,
        last24h,
        byLevel: Object.fromEntries(byLevel.map((d) => [d._id, d.count])),
        bySource: Object.fromEntries(bySource.map((d) => [d._id, d.count])),
        topScopes: topScopes.map((d) => ({ scope: d._id, count: d.count })),
        timeline: timeline.map((d) => ({
          hour: d._id,
          errors: d.errors,
          warnings: d.warnings,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

const deleteSchema = z.object({
  before: z.string().optional(),
});

router.delete(
  "/",
  requireAdminKey,
  validate(deleteSchema, "query"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = req.query as unknown as z.infer<typeof deleteSchema>;
      const filter = q.before ? { createdAt: { $lt: new Date(q.before) } } : {};
      const result = await LogEntry.deleteMany(filter);
      res.json({ success: true, data: { deleted: result.deletedCount } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
