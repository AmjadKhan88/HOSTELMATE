export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;
  readonly isOperational: boolean;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export const Errors = {
  badRequest: (message = 'Invalid request', details?: unknown) =>
    new AppError(400, 'BAD_REQUEST', message, details),
  validation: (message = 'Validation failed', details?: unknown) =>
    new AppError(422, 'VALIDATION_ERROR', message, details),
  unauthorized: (message = 'Please sign in to continue') =>
    new AppError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'You do not have permission to do that') =>
    new AppError(403, 'FORBIDDEN', message),
  notFound: (message = 'Not found') => new AppError(404, 'NOT_FOUND', message),
  conflict: (message = 'This action conflicts with existing data', details?: unknown) =>
    new AppError(409, 'CONFLICT', message, details),
  insufficientFunds: (message = 'The group wallet does not have enough balance') =>
    new AppError(422, 'INSUFFICIENT_FUNDS', message),
  duplicateRequest: (message = 'This request was already processed') =>
    new AppError(409, 'DUPLICATE_REQUEST', message),
  tooManyRequests: (message = 'Too many requests, please try again later') =>
    new AppError(429, 'RATE_LIMITED', message),
  internal: (message = 'Something went wrong') => new AppError(500, 'INTERNAL_ERROR', message),
};

export function assertFound<T>(value: T | null | undefined, message = 'Resource not found'): T {
  if (value === null || value === undefined) throw Errors.notFound(message);
  return value;
}

export function isDuplicateKeyError(error: unknown): error is { code: number; keyPattern?: Record<string, unknown> } {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}
