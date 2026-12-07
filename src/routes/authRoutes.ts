import { Router } from "express";
import {
  createDemoSession,
  sendOtp,
  verifyOtp,
  login,
  refresh,
  logout,
  getMe,
} from "../controllers/authController";
import { env } from "../config/env";
import { authenticate } from "../middleware/auth";
import { authLimiter, otpLimiter } from "../middleware/rateLimiter";
import { validate } from "../middleware/validate";
import {
  sendOtpSchema,
  verifyOtpSchema,
  passwordLoginSchema,
} from "../schemas/authSchemas";

const router = Router();

if (env.NODE_ENV === "development" && env.ENABLE_DEMO_LOGIN) {
  router.post("/dev-session", authLimiter, createDemoSession);
}

/**
 * @swagger
 * tags:
 *   - name: Auth
 *     description: Phone OTP auth (primary) and legacy password login
 */

/**
 * @swagger
 * /api/auth/otp/send:
 *   post:
 *     summary: Send OTP to phone (2Factor.in)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone, purpose]
 *             properties:
 *               phone: { type: string, example: "+919876543210" }
 *               purpose: { type: string, enum: [register, login] }
 *     responses:
 *       200: { description: OTP sent }
 *       429: { description: Rate limited }
 */
router.post("/otp/send", otpLimiter, validate(sendOtpSchema), sendOtp);

/**
 * @swagger
 * /api/auth/otp/verify:
 *   post:
 *     summary: Verify OTP and register or login
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [phone, otp, purpose]
 *             properties:
 *               phone: { type: string }
 *               otp: { type: string, example: "123456" }
 *               purpose: { type: string, enum: [register, login] }
 *               firstName: { type: string }
 *               lastName: { type: string }
 *               email: { type: string, format: email }
 *               location: { type: string, description: Required for register }
 *               age: { type: integer, minimum: 13, description: Required for register }
 *     responses:
 *       200: { description: Logged in }
 *       201: { description: Account created }
 */
router.post("/otp/verify", otpLimiter, validate(verifyOtpSchema), verifyOtp);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Legacy password login (OTP preferred)
 *     tags: [Auth]
 */
router.post("/login", authLimiter, validate(passwordLoginSchema), login);

router.post("/refresh", refresh);
router.post("/logout", authenticate, logout);
router.get("/me", authenticate, getMe);

export default router;
