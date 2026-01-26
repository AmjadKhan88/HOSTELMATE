import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import type { Request } from 'express';
import type { AuthSessionDTO, SessionDTO } from '@hostelmate/shared';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { RefreshToken } from '../models/refreshToken.model';
import { User } from '../models/user.model';
import { Errors, isDuplicateKeyError } from '../utils/errors';
import { sendPasswordResetEmail } from '../utils/mailer';
import { recordAudit } from './audit.service';
import { serializeSession, serializeUser } from './serializers';

const BCRYPT_ROUNDS = 12;

export interface DeviceContext {
  deviceName?: string;
  platform?: string;
  ip?: string;
  userAgent?: string;
}

export interface AuthResult extends AuthSessionDTO {
  familyId: string;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function hashesEqual(a: string, b: string): boolean {
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  if (first.length !== second.length) return false;
  return timingSafeEqual(first, second);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signAccessToken(userId: string, familyId: string): string {
  return jwt.sign({ sub: userId, sid: familyId }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL_MINUTES * 60,
    issuer: 'hostelmate-api',
  });
}

function accessTokenExpiry(): Date {
  return new Date(Date.now() + env.ACCESS_TOKEN_TTL_MINUTES * 60 * 1000);
}

async function createRefreshToken(params: {
  userId: string | Types.ObjectId;
  familyId: string;
  device: DeviceContext;
  tokenId?: Types.ObjectId;
}): Promise<{ rawToken: string; tokenHash: string; expiresAt: Date }> {
  const tokenId = params.tokenId ?? new Types.ObjectId();
  const secret = randomBytes(48).toString('hex');
  const rawToken = `${tokenId.toString()}.${secret}`;
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  await RefreshToken.create({
    _id: tokenId,
    userId: params.userId,
    tokenHash,
    familyId: params.familyId,
    deviceName: params.device.deviceName ?? 'Unknown device',
    platform: params.device.platform ?? null,
    ip: params.device.ip ?? null,
    userAgent: params.device.userAgent ?? null,
    expiresAt,
    lastUsedAt: new Date(),
  });

  return { rawToken, tokenHash, expiresAt };
}

async function buildSession(params: {
  user: any;
  familyId: string;
  device: DeviceContext;
  tokenId?: Types.ObjectId;
}): Promise<AuthResult> {
  const { rawToken } = await createRefreshToken({
    userId: params.user._id,
    familyId: params.familyId,
    device: params.device,
    tokenId: params.tokenId,
  });
  return {
    user: serializeUser(params.user),
    accessToken: signAccessToken(String(params.user._id), params.familyId),
    refreshToken: rawToken,
    accessTokenExpiresAt: accessTokenExpiry().toISOString(),
    familyId: params.familyId,
  };
}

export function deviceFromRequest(req: Request, overrides?: Partial<DeviceContext>): DeviceContext {
  return {
    deviceName:
      overrides?.deviceName ??
      (req.get('x-device-name') || (req.get('user-agent') ?? 'Unknown device')).slice(0, 80),
    platform: overrides?.platform ?? req.get('x-device-platform') ?? undefined,
    ip: req.ip,
    userAgent: req.get('user-agent'),
  };
}

export async function registerUser(
  input: {
    name: string;
    username: string;
    email: string;
    phone?: string;
    password: string;
  },
  req: Request,
): Promise<AuthResult> {
  const existing = await User.findOne({
    $or: [{ email: input.email.toLowerCase() }, { username: input.username.toLowerCase() }],
  }).lean();
  if (existing) {
    if (existing.email === input.email.toLowerCase()) {
      throw Errors.conflict('An account with this email already exists.');
    }
    throw Errors.conflict('This username is already taken.');
  }

  const passwordHash = await hashPassword(input.password);
  let user;
  try {
    user = await User.create({
      name: input.name,
      username: input.username,
      email: input.email,
      phone: input.phone || null,
      passwordHash,
      passwordUpdatedAt: new Date(),
      lastLoginAt: new Date(),
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw Errors.conflict('An account with this email or username already exists.');
    }
    throw error;
  }

  const familyId = new Types.ObjectId().toString();
  const device = deviceFromRequest(req);
  await recordAudit({
    actorId: user._id,
    action: 'AUTH_REGISTER',
    entityType: 'User',
    entityId: String(user._id),
  });

  return buildSession({ user, familyId, device });
}

export async function loginUser(
  input: { identifier: string; password: string; deviceName?: string; platform?: string },
  req: Request,
): Promise<AuthResult> {
  const identifier = input.identifier.toLowerCase().trim();
  const user = await User.findOne({
    $or: [{ email: identifier }, { username: identifier }],
  }).select('+passwordHash');

  if (!user || !user.isActive) {
    throw Errors.unauthorized('Incorrect email/username or password.');
  }
  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) throw Errors.unauthorized('Incorrect email/username or password.');

  user.lastLoginAt = new Date();
  await user.save();

  const familyId = new Types.ObjectId().toString();
  const device = deviceFromRequest(req, {
    deviceName: input.deviceName,
    platform: input.platform,
  });

  await recordAudit({
    actorId: user._id,
    action: 'AUTH_LOGIN',
    entityType: 'User',
    entityId: String(user._id),
    req,
  });

  return buildSession({ user, familyId, device });
}

export async function rotateRefreshToken(
  rawToken: string,
  req: Request,
): Promise<AuthResult> {
  const [tokenId, secret] = rawToken.split('.');
  if (!tokenId || !secret || !Types.ObjectId.isValid(tokenId)) {
    throw Errors.unauthorized('Invalid refresh token.');
  }

  const existing = await RefreshToken.findById(tokenId);
  if (!existing) throw Errors.unauthorized('Invalid refresh token.');

  const providedHash = sha256(rawToken);
  if (!hashesEqual(providedHash, existing.tokenHash)) {
    throw Errors.unauthorized('Invalid refresh token.');
  }

  if (existing.revokedAt) {
    // Reuse of a rotated token is a strong signal of token theft.
    await RefreshToken.updateMany(
      { familyId: existing.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    throw Errors.unauthorized('This session has been revoked. Please sign in again.');
  }

  if (existing.expiresAt.getTime() < Date.now()) {
    throw Errors.unauthorized('Your session has expired. Please sign in again.');
  }

  const newTokenId = new Types.ObjectId();
  const newSecret = randomBytes(48).toString('hex');
  const newRawToken = `${newTokenId.toString()}.${newSecret}`;
  const newHash = sha256(newRawToken);

  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: existing._id, revokedAt: null },
    { $set: { revokedAt: new Date(), replacedByHash: newHash, lastUsedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!claimed) {
    await RefreshToken.updateMany(
      { familyId: existing.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    throw Errors.unauthorized('This session has been revoked. Please sign in again.');
  }

  const user = await User.findById(existing.userId);
  if (!user || !user.isActive) {
    throw Errors.unauthorized('This account is not active.');
  }

  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await RefreshToken.create({
    _id: newTokenId,
    userId: user._id,
    tokenHash: newHash,
    familyId: existing.familyId,
    deviceName: existing.deviceName ?? undefined,
    platform: existing.platform ?? undefined,
    ip: req.ip,
    userAgent: req.get('user-agent') ?? undefined,
    expiresAt,
    lastUsedAt: new Date(),
  });

  return {
    user: serializeUser(user),
    accessToken: signAccessToken(String(user._id), existing.familyId),
    refreshToken: newRawToken,
    accessTokenExpiresAt: accessTokenExpiry().toISOString(),
    familyId: existing.familyId,
  };
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const [tokenId] = rawToken.split('.');
  if (!tokenId || !Types.ObjectId.isValid(tokenId)) return;
  const token = await RefreshToken.findById(tokenId);
  if (!token) return;
  await RefreshToken.updateMany(
    { familyId: token.familyId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
}

export async function requestPasswordReset(email: string): Promise<{ devToken?: string }> {
  const user = await User.findOne({ email: email.toLowerCase(), isActive: true });
  if (!user) return {}; // Never reveal whether an account exists.

  const code = randomBytes(6)
    .toString('base64url')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase();
  user.passwordResetTokenHash = sha256(code);
  user.passwordResetExpiresAt = new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000);
  await user.save();

  if (env.isProduction) {
    await sendPasswordResetEmail(user.email, user.name, code);
    return {};
  }

  logger.info({ email: user.email, code }, 'Password reset code (development)');
  await sendPasswordResetEmail(user.email, user.name, code);
  return { devToken: env.isTest ? code : code };
}

export async function resetPassword(
  token: string,
  newPassword: string,
  req?: Request,
): Promise<void> {
  const normalized = token.trim().toUpperCase();
  const tokenHash = sha256(normalized);
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
    isActive: true,
  }).select('+passwordResetTokenHash +passwordResetExpiresAt +passwordHash');

  if (!user) {
    throw Errors.badRequest('This reset code is invalid or has expired.');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordUpdatedAt = new Date();
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;
  await user.save();

  await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  await recordAudit({
    actorId: user._id,
    action: 'AUTH_PASSWORD_RESET',
    entityType: 'User',
    entityId: String(user._id),
    req,
  });
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  req: Request,
): Promise<AuthResult> {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw Errors.unauthorized();
  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) throw Errors.validation('Your current password is incorrect.', { currentPassword: 'Incorrect password' });

  if (await verifyPassword(newPassword, user.passwordHash)) {
    throw Errors.validation('Choose a new password that is different from your current one.');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordUpdatedAt = new Date();
  await user.save();

  await RefreshToken.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });

  const familyId = new Types.ObjectId().toString();
  const session = await buildSession({
    user,
    familyId,
    device: deviceFromRequest(req, { deviceName: 'Current device' }),
  });
  await recordAudit({
    actorId: user._id,
    action: 'AUTH_PASSWORD_RESET',
    entityType: 'User',
    entityId: String(user._id),
    req,
  });
  return session;
}

export async function listSessions(
  userId: string,
  currentFamilyId?: string,
): Promise<SessionDTO[]> {
  const rows = await RefreshToken.aggregate([
    {
      $match: {
        userId: new Types.ObjectId(userId),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$familyId',
        doc: { $first: '$$ROOT' },
      },
    },
    { $replaceRoot: { newRoot: '$doc' } },
    { $sort: { createdAt: -1 } },
  ]);
  return rows.map((row) => serializeSession(row, currentFamilyId));
}

export async function revokeSession(userId: string, familyId: string): Promise<void> {
  const result = await RefreshToken.updateMany(
    { userId, familyId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
  if (!result.matchedCount) throw Errors.notFound('Session not found.');
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

export async function deleteAccountData(userId: string): Promise<void> {
  const user = await User.findById(userId);
  if (!user) throw Errors.notFound('Account not found.');
  await revokeAllSessions(userId);
  user.isActive = false;
  user.email = `deleted-${user._id}-${user.email}`;
  user.username = `deleted_${user._id}`;
  user.name = 'Deleted member';
  user.phone = null;
  user.avatarUrl = null;
  user.pushTokens = [];
  await user.save();
}
