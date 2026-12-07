import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { env } from "../config/env";

const LOG_DIR = path.join(__dirname, "..", "..", "logs");

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
type Level = keyof typeof LEVELS;

const MIN_LEVEL =
  (env.LOG_LEVEL && LEVELS[env.LOG_LEVEL]) ||
  (env.NODE_ENV === "production" ? LEVELS.info : LEVELS.debug);

let fileSinkBroken = false;

function ensureLogDir(): boolean {
  if (fileSinkBroken) return false;
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    return true;
  } catch {
    fileSinkBroken = true;
    return false;
  }
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function writeLine(filePrefix: string, line: string): void {
  if (!ensureLogDir()) return;
  const file = path.join(LOG_DIR, `${filePrefix}-${dateStamp()}.log`);
  fs.appendFile(file, `${line}\n`, () => undefined);
}

type LogMeta = Record<string, unknown> & {
  source?: "client" | "server";
  scope?: string;
  stack?: string;
  context?: unknown;
  statusCode?: number;
  method?: string;
  url?: string;
  platform?: string;
  platformVersion?: string;
  clientTimestamp?: string | Date;
  ip?: string;
  userId?: unknown;
};

function writeMongo(level: Level, message: string, meta?: LogMeta): void {
  if (level !== "error" && level !== "warn") return;
  if (mongoose.connection.readyState !== 1) return;

  try {
    // Lazy require avoids circular import at load time
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { LogEntry } = require("../models/LogEntry") as typeof import("../models/LogEntry");
    const m = meta || {};
    void LogEntry.create({
      level,
      source: m.source === "client" ? "client" : "server",
      scope: m.scope,
      message: String(message).slice(0, 2000),
      stack: typeof m.stack === "string" ? m.stack.slice(0, 8000) : undefined,
      context: m.context,
      statusCode: m.statusCode,
      method: m.method,
      url: m.url,
      platform: m.platform,
      platformVersion: m.platformVersion,
      clientTimestamp: m.clientTimestamp,
      ip: typeof m.ip === "string" ? m.ip : undefined,
      userId:
        typeof m.userId === "string" || m.userId instanceof mongoose.Types.ObjectId
          ? m.userId
          : undefined,
    }).catch((err: Error) => {
      console.error("logger: mongo sink failed:", err.message);
    });
  } catch (err) {
    const e = err as Error;
    console.error("logger: mongo sink failed:", e.message);
  }
}

function log(level: Level, message: string, meta?: LogMeta): void {
  if (LEVELS[level] < MIN_LEVEL) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(meta && Object.keys(meta).length ? { meta } : {}),
  };

  let line: string;
  try {
    line = JSON.stringify(entry);
  } catch {
    line = JSON.stringify({
      timestamp: entry.timestamp,
      level,
      message: String(message),
    });
  }

  const consoleFn =
    level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  consoleFn(`[${entry.timestamp}] ${level.toUpperCase()}: ${message}`);
  if (meta && level !== "info") consoleFn(meta);

  writeLine("combined", line);
  if (level === "error" || level === "warn") {
    writeLine("error", line);
  }

  writeMongo(level, message, meta);
}

export const logger = {
  debug: (message: string, meta?: LogMeta) => log("debug", message, meta),
  info: (message: string, meta?: LogMeta) => log("info", message, meta),
  warn: (message: string, meta?: LogMeta) => log("warn", message, meta),
  error: (message: string, meta?: LogMeta) => log("error", message, meta),
};
