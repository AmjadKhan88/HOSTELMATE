import type { NextFunction, Request, Response } from 'express';
import { Errors } from '../utils/errors';

/**
 * Financial writes must carry a client-generated idempotency key so retries and
 * double taps can never duplicate money movements.
 */
export function requireIdempotencyKey(req: Request, _res: Response, next: NextFunction): void {
  const key = req.header('Idempotency-Key')?.trim();
  if (!key) {
    return next(
      Errors.badRequest('An Idempotency-Key header is required for financial operations.'),
    );
  }
  if (key.length < 8 || key.length > 120 || !/^[A-Za-z0-9._:-]+$/.test(key)) {
    return next(
      Errors.badRequest(
        'Idempotency-Key must be 8–120 characters using letters, numbers, dot, colon, underscore or hyphen.',
      ),
    );
  }
  req.idempotencyKey = key;
  next();
}

/** Optional idempotency for non-critical writes such as support requests. */
export function optionalIdempotencyKey(req: Request, _res: Response, next: NextFunction): void {
  const key = req.header('Idempotency-Key')?.trim();
  if (key && key.length >= 8 && key.length <= 120) req.idempotencyKey = key;
  next();
}
