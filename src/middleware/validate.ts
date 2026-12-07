import type { Request, Response, NextFunction } from "express";
import type { ZodSchema } from "zod";
import { ApiError } from "../utils/ApiError";

type RequestPart = "body" | "query" | "params";

/**
 * Validate request body/query/params with Zod and replace with parsed output.
 */
export function validate<T>(schema: ZodSchema<T>, part: RequestPart = "body") {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const message = result.error.issues
        .map((i) => i.message)
        .join(", ");
      next(new ApiError(400, message));
      return;
    }
    // Express types mark these as any-ish; assign parsed data for type-safe controllers.
    (req as Request & Record<RequestPart, T>)[part] = result.data;
    next();
  };
}
