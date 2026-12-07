import mongoose from "mongoose";
import { env } from "./env";
import { logger } from "../utils/logger";

/**
 * Cached Mongoose connection for serverless (Vercel) + long-running (local).
 *
 * On Vercel, every invocation may run in a fresh or reused isolate. Reusing
 * an existing connection avoids the ~1-2s connect overhead and prevents
 * connection storms from `mongoose.connect()` being called per-request.
 *
 * `mongoose.connect()` is idempotent: if already connected/opening, it
 * returns the same promise without opening a second connection.
 */
const MONGODB_CACHE = globalThis as unknown as {
  __mongooseConn?: typeof mongoose;
};

if (!MONGODB_CACHE.__mongooseConn) {
  MONGODB_CACHE.__mongooseConn = mongoose;
}

export async function connectDB(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState >= 1) {
    return mongoose;
  }

  const conn = await mongoose.connect(env.MONGO, {
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
  });
  logger.info(`MongoDB connected: ${conn.connection.host}`);
  return mongoose;
}
