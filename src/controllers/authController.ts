import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { OtpSession } from "../models/OtpSession";
import { User } from "../models/User";
import { getOtpProvider } from "../services/otp";
import { ApiError } from "../utils/ApiError";
import {
  REFRESH_TOKEN_COOKIE,
  refreshCookieOptions,
  serializeUser,
} from "../utils/authHelpers";
import { normalizePhone, toE164 } from "../utils/phone";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../utils/tokens";
import type {
  PasswordLoginInput,
  SendOtpInput,
  VerifyOtpInput,
} from "../schemas/authSchemas";

async function issueSession(user: InstanceType<typeof User>, res: Response) {
  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);

  const withTokens = await User.findById(user._id).select("+refreshTokens");
  const tokens = withTokens?.refreshTokens ? [...withTokens.refreshTokens] : [];
  if (tokens.length >= 5) tokens.shift();
  tokens.push(refreshToken);
  await User.findByIdAndUpdate(user._id, { refreshTokens: tokens });

  res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, refreshCookieOptions);

  return { accessToken, user: serializeUser(user) };
}

export async function createDemoSession(
  _req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const user = await User.findOneAndUpdate(
      { email: "callpay-demo@example.test" },
      {
        $setOnInsert: {
          firstName: "CallPay",
          lastName: "Demo",
          location: "Android emulator",
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    if (!user) {
      throw new ApiError(500, "Could not create the demo account.");
    }

    const sessionData = await issueSession(user, res);
    res.status(200).json({
      success: true,
      message: "Development demo session created.",
      data: sessionData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/otp/send
 */
export async function sendOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as SendOtpInput;
    const phoneDigits = normalizePhone(body.phone);
    const phone = toE164(phoneDigits);
    const { purpose, channel = "sms" } = body;

    const existing = await User.findOne({ phone });

    if (purpose === "register" && existing) {
      throw new ApiError(409, "An account with this phone already exists. Sign in instead.");
    }
    if (purpose === "login" && !existing) {
      throw new ApiError(404, "No account found for this phone. Sign up instead.");
    }
    if (existing && !existing.isActive) {
      throw new ApiError(403, "Account has been deactivated.");
    }

    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const sendsLastHour = await OtpSession.countDocuments({
      phone,
      createdAt: { $gte: hourAgo },
    });
    if (sendsLastHour >= env.OTP_MAX_SENDS_PER_HOUR) {
      throw new ApiError(429, "Too many OTP requests for this number. Try again later.");
    }

    const latest = await OtpSession.findOne({ phone, purpose, consumed: false }).sort({
      createdAt: -1,
    });
    if (latest) {
      const elapsed = (Date.now() - latest.createdAt.getTime()) / 1000;
      if (elapsed < env.OTP_RESEND_COOLDOWN_SECONDS) {
        const wait = Math.ceil(env.OTP_RESEND_COOLDOWN_SECONDS - elapsed);
        throw new ApiError(429, `Please wait ${wait}s before requesting another OTP.`);
      }
    }

    const provider = getOtpProvider();
    const sent = await provider.sendOtp(phoneDigits, { channel });

    await OtpSession.create({
      phone,
      purpose,
      provider: provider.name,
      channel,
      providerSessionId: sent.providerSessionId,
      otpHash: sent.otpHash ?? null,
      expiresAt: new Date(Date.now() + env.OTP_EXPIRY_MINUTES * 60 * 1000),
    });

    res.status(200).json({
      success: true,
      message:
        channel === "voice"
          ? "OTP call placed successfully."
          : "OTP sent successfully.",
      data: {
        phone,
        purpose,
        channel,
        expiresInSeconds: env.OTP_EXPIRY_MINUTES * 60,
        provider: provider.name,
        // Helpful in mock/dev only — never expose OTP in real SMS mode
        ...(provider.name === "mock" && env.NODE_ENV !== "production"
          ? { hint: "Check server logs for the mock OTP." }
          : {}),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/otp/verify
 */
export async function verifyOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as VerifyOtpInput;
    const phoneDigits = normalizePhone(body.phone);
    const phone = toE164(phoneDigits);
    const { purpose, otp } = body;

    const session = await OtpSession.findOne({
      phone,
      purpose,
      consumed: false,
    })
      .sort({ createdAt: -1 })
      .select("+otpHash");

    if (!session) {
      throw new ApiError(400, "No active OTP session. Request a new code.");
    }
    if (session.expiresAt.getTime() < Date.now()) {
      throw new ApiError(400, "OTP has expired. Request a new code.");
    }
    if (session.attempts >= env.OTP_MAX_ATTEMPTS) {
      throw new ApiError(429, "Too many invalid OTP attempts. Request a new code.");
    }

    const provider =
      session.provider === "twofactor"
        ? (await import("../services/otp/twofactor")).twoFactorOtpProvider
        : (await import("../services/otp/mock")).mockOtpProvider;

    let matched = false;
    try {
      matched = await provider.verifyOtp({
        providerSessionId: session.providerSessionId,
        otp,
        otpHash: session.otpHash,
      });
    } catch (err) {
      await OtpSession.updateOne({ _id: session._id }, { $inc: { attempts: 1 } });
      throw err;
    }

    if (!matched) {
      await OtpSession.updateOne({ _id: session._id }, { $inc: { attempts: 1 } });
      throw new ApiError(401, "Invalid OTP.");
    }

    await OtpSession.updateOne({ _id: session._id }, { $set: { consumed: true } });

    let user = await User.findOne({ phone });

    if (purpose === "register") {
      if (user) {
        throw new ApiError(409, "An account with this phone already exists.");
      }

      const email = body.email!.trim().toLowerCase();
      const emailTaken = await User.findOne({ email });
      if (emailTaken) {
        throw new ApiError(409, "An account with this email already exists.");
      }

      user = await User.create({
        firstName: body.firstName!.trim(),
        lastName: body.lastName!.trim(),
        email,
        phone,
        phoneVerified: true,
        phoneVerifiedAt: new Date(),
        location: body.location!.trim(),
        age: body.age!,
      });
    } else {
      if (!user) {
        throw new ApiError(404, "No account found for this phone.");
      }
      if (!user.isActive) {
        throw new ApiError(403, "Account has been deactivated.");
      }
      if (!user.phoneVerified) {
        user.phoneVerified = true;
        user.phoneVerifiedAt = new Date();
        await user.save();
      }
    }

    const sessionData = await issueSession(user, res);

    res.status(purpose === "register" ? 201 : 200).json({
      success: true,
      message:
        purpose === "register"
          ? "Account created successfully."
          : "Logged in successfully.",
      data: sessionData,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Legacy password login (optional). Prefer OTP.
 * POST /api/auth/login
 */
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as PasswordLoginInput;
    const normalizedEmail = body.email?.trim().toLowerCase();
    const normalizedPhone = body.phone
      ? toE164(normalizePhone(body.phone))
      : undefined;

    const queryClauses = [
      ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
      ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
    ];

    const user = await User.findOne({ $or: queryClauses }).select(
      "+password +refreshTokens +loginAttempts +lockUntil"
    );

    if (!user) {
      throw new ApiError(401, "Invalid email/phone or password.");
    }
    if (user.isLocked()) {
      throw new ApiError(
        423,
        "Account is temporarily locked due to too many failed login attempts. Try again later."
      );
    }
    if (!user.isActive) {
      throw new ApiError(403, "Account has been deactivated.");
    }
    if (!user.password) {
      throw new ApiError(400, "This account uses OTP sign-in. Request an OTP instead.");
    }

    const isPasswordValid = await user.comparePassword(body.password);
    if (!isPasswordValid) {
      await user.incrementLoginAttempts();
      throw new ApiError(401, "Invalid email/phone or password.");
    }

    await user.resetLoginAttempts();
    const sessionData = await issueSession(user, res);

    res.status(200).json({
      success: true,
      message: "Logged in successfully.",
      data: sessionData,
    });
  } catch (error) {
    next(error);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies[REFRESH_TOKEN_COOKIE] as string | undefined;
    if (!token) {
      throw new ApiError(401, "No refresh token provided.");
    }

    let decoded: { id: string };
    try {
      decoded = verifyRefreshToken(token);
    } catch {
      throw new ApiError(401, "Invalid or expired refresh token.");
    }

    const user = await User.findById(decoded.id).select("+refreshTokens");
    if (!user || !user.isActive) {
      throw new ApiError(401, "User not found or account deactivated.");
    }

    const tokenIndex = user.refreshTokens.indexOf(token);
    if (tokenIndex === -1) {
      await User.findByIdAndUpdate(user._id, { refreshTokens: [] });
      res.clearCookie(REFRESH_TOKEN_COOKIE);
      throw new ApiError(401, "Token reuse detected. All sessions invalidated.");
    }

    const newAccessToken = generateAccessToken(user._id);
    const newRefreshToken = generateRefreshToken(user._id);
    user.refreshTokens[tokenIndex] = newRefreshToken;
    await User.findByIdAndUpdate(user._id, { refreshTokens: user.refreshTokens });

    res.cookie(REFRESH_TOKEN_COOKIE, newRefreshToken, refreshCookieOptions);
    res.status(200).json({
      success: true,
      data: { accessToken: newAccessToken },
    });
  } catch (error) {
    next(error);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies[REFRESH_TOKEN_COOKIE] as string | undefined;
    if (token && req.user?.id) {
      await User.findByIdAndUpdate(req.user.id, { $pull: { refreshTokens: token } });
    }
    res.clearCookie(REFRESH_TOKEN_COOKIE);
    res.status(200).json({ success: true, message: "Logged out successfully." });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await User.findById(req.user!.id);
    if (!user) {
      throw new ApiError(404, "User not found.");
    }
    res.status(200).json({
      success: true,
      data: { user: serializeUser(user) },
    });
  } catch (error) {
    next(error);
  }
}
