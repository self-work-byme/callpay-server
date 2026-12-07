import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const otpSessionSchema = new Schema(
  {
    phone: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    purpose: {
      type: String,
      enum: ["register", "login"],
      required: true,
    },
    provider: {
      type: String,
      enum: ["twofactor", "mock"],
      required: true,
    },
    /** Delivery channel: "sms" (default) or "voice" (automated call). */
    channel: {
      type: String,
      enum: ["sms", "voice"],
      default: "sms",
    },
    /** 2Factor session id, or mock session id */
    providerSessionId: {
      type: String,
      required: true,
      index: true,
    },
    /** Only for mock provider — bcrypt hash of OTP */
    otpHash: {
      type: String,
      select: false,
      default: null,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    consumed: {
      type: Boolean,
      default: false,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

otpSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpSessionSchema.index({ phone: 1, purpose: 1, createdAt: -1 });

export type IOtpSession = InferSchemaType<typeof otpSessionSchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
};

export type OtpSessionModel = Model<IOtpSession>;

export const OtpSession: OtpSessionModel =
  (mongoose.models.OtpSession as OtpSessionModel) ||
  mongoose.model<IOtpSession>("OtpSession", otpSessionSchema);
