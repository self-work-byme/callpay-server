import type { Request, Response, NextFunction } from "express";

function sanitizeValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === "string") return val;
  if (Array.isArray(val)) return val.map(sanitizeValue);
  if (typeof val === "object") {
    const clean: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>)) {
      if (key.startsWith("$") || key.includes(".")) continue;
      clean[key] = sanitizeValue((val as Record<string, unknown>)[key]);
    }
    return clean;
  }
  return val;
}

export function sanitize(req: Request, _res: Response, next: NextFunction): void {
  if (req.body) req.body = sanitizeValue(req.body);
  next();
}
