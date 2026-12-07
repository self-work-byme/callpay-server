import type { Request, Response, NextFunction } from "express";
import { AdImpression, PLACEMENTS } from "../models/AdImpression";
import { User } from "../models/User";
import { ApiError } from "../utils/ApiError";
import {
  POINTS_PER_USD,
  AD_MAX_PAID_EVENTS_PER_HOUR,
  AD_MAX_VALUE_USD,
} from "../config/constants";
import type { RecordImpressionInput } from "../schemas/adSchemas";

const MICROS_PER_UNIT = 1_000_000;

function toMicros(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value * MICROS_PER_UNIT);
}

export function microsToUsd(micros: number): number {
  return Number(((micros || 0) / MICROS_PER_UNIT).toFixed(6));
}

export function pointsFromMicros(valueMicros: number): number {
  const usd = (valueMicros || 0) / MICROS_PER_UNIT;
  return Math.floor(usd * POINTS_PER_USD);
}

function serializeImpression(doc: {
  _id: unknown;
  placement: string;
  adUnitId: string;
  platform?: string | null;
  eventType: string;
  valueMicros?: number | null;
  currencyCode?: string | null;
  precision?: number | null;
  pointsAwarded?: number | null;
  clientEventId: string;
  createdAt: Date;
}) {
  return {
    id: doc._id,
    placement: doc.placement,
    adUnitId: doc.adUnitId,
    platform: doc.platform,
    eventType: doc.eventType,
    valueMicros: doc.valueMicros || 0,
    valueUsd: microsToUsd(doc.valueMicros || 0),
    currencyCode: doc.currencyCode || "USD",
    precision: doc.precision || 0,
    pointsAwarded: doc.pointsAwarded || 0,
    clientEventId: doc.clientEventId,
    createdAt: doc.createdAt,
  };
}

export async function recordImpression(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const body = req.body as RecordImpressionInput;
    const userId = req.user!.id;
    const valueMicros = toMicros(body.value ?? 0);
    const currency = (body.currencyCode || "USD").toUpperCase().slice(0, 3);

    const existing = await AdImpression.findOne({ clientEventId: body.clientEventId });
    if (existing) {
      if (String(existing.userId) !== String(userId)) {
        throw new ApiError(409, "Event already recorded for another user.");
      }
      res.status(200).json({
        success: true,
        message: "Impression already recorded.",
        data: { impression: serializeImpression(existing), duplicated: true },
      });
      return;
    }

    if (body.eventType === "paid") {
      const valueUsd = valueMicros / MICROS_PER_UNIT;
      if (valueUsd > AD_MAX_VALUE_USD) {
        throw new ApiError(400, "Ad revenue value exceeds allowed maximum.");
      }
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const paidCount = await AdImpression.countDocuments({
        userId,
        eventType: "paid",
        createdAt: { $gte: hourAgo },
      });
      if (paidCount >= AD_MAX_PAID_EVENTS_PER_HOUR) {
        throw new ApiError(429, "Too many paid ad events. Try again later.");
      }
    }

    const pointsAwarded =
      body.eventType === "paid" && valueMicros > 0 ? pointsFromMicros(valueMicros) : 0;

    const impression = await AdImpression.create({
      userId,
      placement: body.placement,
      adUnitId: body.adUnitId.trim(),
      platform: body.platform,
      eventType: body.eventType,
      valueMicros,
      currencyCode: currency,
      precision: body.precision ?? 0,
      pointsAwarded,
      clientEventId: body.clientEventId.trim(),
      deviceInfo: body.deviceInfo,
    });

    let userSnapshot = null;
    if (pointsAwarded > 0 || (body.eventType === "paid" && valueMicros > 0)) {
      const updated = await User.findByIdAndUpdate(
        userId,
        {
          $inc: {
            pointsBalance: pointsAwarded,
            lifetimePoints: pointsAwarded,
            lifetimeRevenueMicros: valueMicros,
          },
          $set: { lifetimeRevenueCurrency: currency },
        },
        {
          new: true,
          select:
            "pointsBalance lifetimePoints lifetimeRevenueMicros lifetimeRevenueCurrency",
        }
      );
      userSnapshot = updated
        ? {
            pointsBalance: updated.pointsBalance,
            lifetimePoints: updated.lifetimePoints,
            lifetimeRevenueUsd: microsToUsd(updated.lifetimeRevenueMicros || 0),
            lifetimeRevenueCurrency: updated.lifetimeRevenueCurrency,
          }
        : null;
    }

    res.status(201).json({
      success: true,
      message: "Impression recorded.",
      data: {
        impression: serializeImpression(impression),
        pointsAwarded,
        user: userSnapshot,
        duplicated: false,
      },
    });
  } catch (error) {
    const e = error as { code?: number };
    if (e?.code === 11000) {
      try {
        const dup = await AdImpression.findOne({
          clientEventId: (req.body as RecordImpressionInput).clientEventId,
        });
        if (dup) {
          res.status(200).json({
            success: true,
            message: "Impression already recorded.",
            data: { impression: serializeImpression(dup), duplicated: true },
          });
          return;
        }
      } catch {
        /* fall through */
      }
      next(new ApiError(409, "Duplicate impression event."));
      return;
    }
    next(error);
  }
}

export async function getEarnings(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.user!.id).select(
      "pointsBalance lifetimePoints lifetimeRevenueMicros lifetimeRevenueCurrency location firstName lastName"
    );
    if (!user) throw new ApiError(404, "User not found.");

    const [impressionCount, paidCount, recent] = await Promise.all([
      AdImpression.countDocuments({ userId: user._id }),
      AdImpression.countDocuments({ userId: user._id, eventType: "paid" }),
      AdImpression.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);

    res.status(200).json({
      success: true,
      data: {
        pointsBalance: user.pointsBalance || 0,
        lifetimePoints: user.lifetimePoints || 0,
        lifetimeRevenueUsd: microsToUsd(user.lifetimeRevenueMicros || 0),
        lifetimeRevenueCurrency: user.lifetimeRevenueCurrency || "USD",
        impressionCount,
        paidEventCount: paidCount,
        location: user.location,
        recentImpressions: recent.map(serializeImpression),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAdminStats(req: Request, res: Response, next: NextFunction) {
  try {
    const sinceRaw = typeof req.query.since === "string" ? req.query.since : undefined;
    const since = sinceRaw
      ? new Date(sinceRaw)
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    if (Number.isNaN(since.getTime())) {
      throw new ApiError(400, "Invalid since date.");
    }

    const [totals, byPlacement, topUsers] = await Promise.all([
      AdImpression.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: "$eventType",
            count: { $sum: 1 },
            revenueMicros: { $sum: "$valueMicros" },
            pointsAwarded: { $sum: "$pointsAwarded" },
          },
        },
      ]),
      AdImpression.aggregate([
        { $match: { createdAt: { $gte: since }, eventType: "paid" } },
        {
          $group: {
            _id: "$placement",
            count: { $sum: 1 },
            revenueMicros: { $sum: "$valueMicros" },
            pointsAwarded: { $sum: "$pointsAwarded" },
          },
        },
        { $sort: { revenueMicros: -1 } },
      ]),
      AdImpression.aggregate([
        { $match: { createdAt: { $gte: since }, eventType: "paid" } },
        {
          $group: {
            _id: "$userId",
            paidEvents: { $sum: 1 },
            revenueMicros: { $sum: "$valueMicros" },
            pointsAwarded: { $sum: "$pointsAwarded" },
          },
        },
        { $sort: { revenueMicros: -1 } },
        { $limit: 25 },
        {
          $lookup: {
            from: "users",
            localField: "_id",
            foreignField: "_id",
            as: "user",
          },
        },
        { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            userId: "$_id",
            paidEvents: 1,
            revenueMicros: 1,
            revenueUsd: { $divide: ["$revenueMicros", MICROS_PER_UNIT] },
            pointsAwarded: 1,
            firstName: "$user.firstName",
            lastName: "$user.lastName",
            phone: "$user.phone",
            email: "$user.email",
          },
        },
      ]),
    ]);

    const summary = { impression: 0, paid: 0, revenueMicros: 0, pointsAwarded: 0 };
    for (const row of totals) {
      if (row._id === "impression") summary.impression = row.count;
      if (row._id === "paid") {
        summary.paid = row.count;
        summary.revenueMicros = row.revenueMicros;
        summary.pointsAwarded = row.pointsAwarded;
      }
    }

    res.status(200).json({
      success: true,
      data: {
        since,
        summary: {
          ...summary,
          revenueUsd: microsToUsd(summary.revenueMicros),
        },
        byPlacement: byPlacement.map((p) => ({
          placement: p._id,
          count: p.count,
          revenueUsd: microsToUsd(p.revenueMicros),
          pointsAwarded: p.pointsAwarded,
        })),
        topUsers,
        placements: PLACEMENTS,
      },
    });
  } catch (error) {
    next(error);
  }
}
