import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../middlewares/errorHandler.js';

/** An async route handler. Wrap it in `handle` so a thrown error reaches the error middleware. */
export type Handler = (req: Request, res: Response) => Promise<void>;

export const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction): void => {
  fn(req, res).catch(next);
};

/** The signed-in user's id; 401 UNAUTHORIZED when the request carries none. */
export const userIdOf = (req: Request): string => {
  const userId = req.user?.userId;
  if (!userId) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  return userId;
};

/**
 * Validates input against a Zod schema, or throws 400 VALIDATION_ERROR naming each problem
 * ("field message; ..."). A problem with the input as a whole is named `emptyPathLabel`.
 */
export function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, input: unknown, emptyPathLabel = 'request'): T {
  const parsed = schema.safeParse(input ?? {});
  if (!parsed.success) {
    const detail = parsed.error.issues.map(i => `${i.path.join('.') || emptyPathLabel} ${i.message}`).join('; ');
    throw new AppError(`Invalid request: ${detail}`, 400, 'VALIDATION_ERROR');
  }
  return parsed.data;
}
