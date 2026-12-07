import type { Express } from "express";
import helmet from "helmet";
import cors from "cors";
import { env } from "../config/env";

export function setupSecurity(app: Express): void {
  app.use(helmet());

  if (env.NODE_ENV === "production") {
    const allowedOrigins = env.ALLOWED_ORIGINS
      ? env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    app.use(
      cors({
        origin: (origin, callback) => {
          if (!origin) return callback(null, true);
          if (allowedOrigins.includes("*")) return callback(null, true);
          if (allowedOrigins.includes(origin)) return callback(null, true);
          return callback(new Error("Not allowed by CORS"));
        },
        credentials: true,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["Content-Type", "Authorization", "x-admin-key"],
      })
    );
  } else {
    app.use(cors({ origin: true, credentials: true }));
  }

  app.disable("x-powered-by");
}
