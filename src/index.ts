import path from "path";
import express from "express";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import swaggerUi from "swagger-ui-express";
import { connectDB } from "./config/db";
import { env } from "./config/env";
import { swaggerSpec } from "./config/swagger";
import { setupSecurity } from "./middleware/security";
import { apiLimiter } from "./middleware/rateLimiter";
import { errorHandler } from "./middleware/errorHandler";
import { sanitize } from "./middleware/sanitize";
import authRoutes from "./routes/authRoutes";
import logRoutes from "./routes/logRoutes";
import adRoutes from "./routes/adRoutes";
import { logger } from "./utils/logger";

const app = express();

app.set("trust proxy", 1);

setupSecurity(app);

app.use(
  "/api-docs",
  (_req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.removeHeader("Content-Security-Policy");
    next();
  },
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: "CallPay API Docs",
    customCss: ".swagger-ui .topbar { display: none }",
  })
);

app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(sanitize);

if (env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

app.use("/api", apiLimiter);

app.get("/api/health", (_req, res) => {
  res.status(200).json({ success: true, message: "CallPay API is running." });
});

app.use("/api/auth", authRoutes);
app.use("/api/logs", logRoutes);
app.use("/api/ads", adRoutes);

app.get("/admin/logs", (_req, res) => {
  res.removeHeader("Content-Security-Policy");
  res.sendFile(path.join(__dirname, "..", "public", "logs-dashboard.html"));
});

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found." });
});

app.use(errorHandler);

process.on("unhandledRejection", (reason) => {
  logger.error("Unhandled promise rejection", {
    reason: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

process.on("uncaughtException", (err) => {
  logger.error("Uncaught exception — shutting down", {
    message: err.message,
    stack: err.stack,
  });
  process.exit(1);
});

/**
 * Vercel (and other serverless platforms) import `app` as the default export
 * and invoke it per-request. We must NOT call `app.listen()` or block on
 * `connectDB()` at module load in that context — the platform handles the
 * HTTP server. We still ensure DB connectivity lazily per-request via the
 * `ensureDb` middleware below.
 *
 * Locally (`VERCEL_ENV` unset and `NODE_ENV !== "production"`), we start a
 * long-running HTTP server as before.
 */
const isServerless =
  process.env.VERCEL === "1" ||
  process.env.VERCEL_ENV !== undefined ||
  !!process.env.AWS_LAMBDA_FUNCTION_NAME;

// Ensure the DB is connected before any request is handled. On Vercel this
// runs per invocation (cached after the first), locally it runs once.
app.use(async (_req: express.Request, _res: express.Response, next: express.NextFunction) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

if (!isServerless) {
  void (async () => {
    try {
      await connectDB();
      app.listen(env.PORT, () => {
        logger.info(`Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
      });
    } catch (err: unknown) {
      const e = err as Error;
      logger.error("Failed to start server", { message: e.message, stack: e.stack });
      process.exit(1);
    }
  })();
}

export default app;
