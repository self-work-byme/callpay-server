import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { AD_PLACEMENTS } from "../config/constants";

const adImpressionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    placement: {
      type: String,
      enum: AD_PLACEMENTS,
      required: true,
    },
    adUnitId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    platform: {
      type: String,
      enum: ["ios", "android", "web", "unknown"],
      default: "unknown",
    },
    eventType: {
      type: String,
      enum: ["impression", "paid"],
      required: true,
    },
    valueMicros: {
      type: Number,
      default: 0,
      min: 0,
    },
    currencyCode: {
      type: String,
      default: "USD",
      uppercase: true,
      trim: true,
      maxlength: 3,
    },
    precision: {
      type: Number,
      default: 0,
      min: 0,
      max: 3,
    },
    pointsAwarded: {
      type: Number,
      default: 0,
      min: 0,
    },
    clientEventId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    deviceInfo: {
      osVersion: { type: String, maxlength: 64 },
      appVersion: { type: String, maxlength: 32 },
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

adImpressionSchema.index({ userId: 1, createdAt: -1 });
adImpressionSchema.index({ clientEventId: 1 }, { unique: true });
adImpressionSchema.index({ eventType: 1, createdAt: -1 });

export type IAdImpression = InferSchemaType<typeof adImpressionSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
};

export type AdImpressionModel = Model<IAdImpression>;

export const AdImpression: AdImpressionModel =
  (mongoose.models.AdImpression as AdImpressionModel) ||
  mongoose.model<IAdImpression>("AdImpression", adImpressionSchema);

export { AD_PLACEMENTS as PLACEMENTS };
