import type { NextFunction, Request, Response } from 'express';
import { MongoServerError } from 'mongodb';
import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { AppError, isDuplicateKeyError } from '../utils/errors';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `The route ${req.method} ${req.originalUrl} does not exist.`,
    },
  });
}

function isZodError(error: unknown): error is ZodError {
  return (
    error instanceof ZodError ||
    (error instanceof Error &&
      error.name === 'ZodError' &&
      typeof (error as { flatten?: unknown }).flatten === 'function')
  );
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) return;

  if (isZodError(error)) {
    const flattened = error.flatten();
    res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Please check the highlighted fields and try again.',
        details: {
          fieldErrors: flattened.fieldErrors,
          formErrors: flattened.formErrors,
        },
      },
    });
    return;
  }

  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      logger.error({ err: error, path: req.originalUrl }, error.message);
    }
    res.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
    return;
  }

  if (error instanceof mongoose.Error.ValidationError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'The data provided is invalid.',
        details: Object.fromEntries(
          Object.entries(error.errors).map(([field, issue]) => [field, issue.message]),
        ),
      },
    });
    return;
  }

  if (error instanceof mongoose.Error.CastError) {
    res.status(400).json({
      error: { code: 'INVALID_ID', message: `Invalid value for ${error.path}.` },
    });
    return;
  }

  if (isDuplicateKeyError(error)) {
    const fields = Object.keys(error.keyPattern ?? {});
    const idempotencyConflict = fields.includes('idempotencyKey');
    res.status(409).json({
      error: {
        code: idempotencyConflict ? 'DUPLICATE_REQUEST' : 'CONFLICT',
        message: idempotencyConflict
          ? 'This request was already processed.'
          : 'This record already exists.',
        ...(env.isDevelopment && fields.length ? { details: { fields } } : {}),
      },
    });
    return;
  }

  if (error instanceof MongoServerError) {
    logger.error({ err: error, path: req.originalUrl }, 'MongoDB server error');
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'The database could not complete this operation. Please try again.',
      },
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message:
          error.code === 'LIMIT_FILE_SIZE'
            ? 'The file is too large. Maximum size is 8 MB.'
            : 'The file could not be uploaded.',
      },
    });
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'The request body is not valid JSON.' },
    });
    return;
  }

  if (
    error instanceof Error &&
    (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError')
  ) {
    res.status(401).json({
      error: { code: 'UNAUTHORIZED', message: 'Your session is invalid. Please sign in again.' },
    });
    return;
  }

  const statusCode =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status: number }).status)
      : 500;
  const message =
    statusCode === 429
      ? 'Too many requests. Please slow down and try again shortly.'
      : 'Something went wrong on our side. Please try again.';

  if (statusCode >= 500) {
    logger.error({ err: error, path: req.originalUrl, method: req.method }, 'Unhandled error');
  }

  res.status(Number.isFinite(statusCode) ? statusCode : 500).json({
    error: {
      code: statusCode === 429 ? 'RATE_LIMITED' : 'INTERNAL_ERROR',
      message,
      ...(env.isDevelopment && error instanceof Error ? { details: error.message } : {}),
    },
  });
}
