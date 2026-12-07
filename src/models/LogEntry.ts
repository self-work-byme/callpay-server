import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { env } from "../config/env";

const RETENTION_DAYS = env.LOG_RETENTION_DAYS;

const logEntrySchema = new Schema(
  {
    level: {
      type: String,
      enum: ["debug", "info", "warn", "error"],
      default: "error",
      index: true,
    },
    source: {
      type: String,
      enum: ["server", "client"],
      default: "server",
      index: true,
    },
    scope: { type: String, maxlength: 100, index: true },
    message: { type: String, required: true, maxlength: 2000 },
    stack: { type: String, maxlength: 8000 },
    context: { type: Schema.Types.Mixed },
    statusCode: { type: Number },
    method: { type: String, maxlength: 10 },
    url: { type: String, maxlength: 500 },
    platform: { type: String, maxlength: 20 },
    platformVersion: { type: String, maxlength: 20 },
    clientTimestamp: { type: Date },
    ip: { type: String, maxlength: 45 },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

logEntrySchema.index({ createdAt: -1 });
logEntrySchema.index({ level: 1, createdAt: -1 });
logEntrySchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_DAYS * 86400 });
logEntrySchema.index({ message: "text", scope: "text" });

export type ILogEntry = InferSchemaType<typeof logEntrySchema> & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
};

export type LogEntryModel = Model<ILogEntry>;

export const LogEntry: LogEntryModel =
  (mongoose.models.LogEntry as LogEntryModel) ||
  mongoose.model<ILogEntry>("LogEntry", logEntrySchema);
