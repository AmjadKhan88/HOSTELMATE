import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/user.model';
import { asyncHandler } from '../utils/asyncHandler';
import { Errors } from '../utils/errors';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  iat?: number;
  exp?: number;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw Errors.unauthorized('Your session has expired. Please sign in again.');
    }
    throw Errors.unauthorized('Invalid session. Please sign in again.');
  }
}

export const requireAuth = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) throw Errors.unauthorized();
    const payload = verifyAccessToken(token);
    if (!payload.sub) throw Errors.unauthorized();
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) throw Errors.unauthorized('This account is not active.');
    req.auth = { ...(req.auth ?? {}), user, sessionId: payload.sid };
    next();
  },
);

/** Populates req.auth if a valid token is present, but never rejects. */
export const optionalAuth = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) return next();
    try {
      const payload = verifyAccessToken(token);
      const user = await User.findById(payload.sub);
      if (user?.isActive) {
        req.auth = { user, sessionId: payload.sid };
      }
    } catch {
      // Ignore invalid tokens for public endpoints (e.g. invite previews).
    }
    next();
  },
);
