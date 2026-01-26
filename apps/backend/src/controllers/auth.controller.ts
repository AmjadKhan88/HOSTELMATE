import type { Request, Response } from 'express';
import type {
  LoginInput,
  RegisterInput,
} from '@hostelmate/shared';
import {
  changePassword,
  deleteAccountData,
  listSessions,
  loginUser,
  logout,
  registerUser,
  requestPasswordReset,
  resetPassword,
  revokeAllSessions,
  revokeSession,
  rotateRefreshToken,
} from '../services/auth.service';
import { getMe } from '../services/user.service';
import { sendData, sendOk } from '../utils/api';
import { body } from '../middleware/validate';
import { Errors } from '../utils/errors';

function currentUserId(req: Request): string {
  const user = req.auth?.user;
  if (!user) throw Errors.unauthorized();
  return String(user._id);
}

function sessionPayload(result: Awaited<ReturnType<typeof registerUser>>) {
  const { familyId: _familyId, ...session } = result;
  return session;
}

export async function register(req: Request, res: Response): Promise<void> {
  const input = body<RegisterInput>(req);
  const result = await registerUser(input, req);
  sendData(res, sessionPayload(result), 201);
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = body<LoginInput>(req);
  const result = await loginUser(input, req);
  sendData(res, sessionPayload(result));
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const input = body<{ refreshToken: string }>(req);
  const result = await rotateRefreshToken(input.refreshToken, req);
  sendData(res, sessionPayload(result));
}

export async function logoutSession(req: Request, res: Response): Promise<void> {
  const input = body<{ refreshToken?: string }>(req);
  await logout(input.refreshToken);
  sendOk(res, 'Signed out.');
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const input = body<{ email: string }>(req);
  const result = await requestPasswordReset(input.email);
  sendData(res, {
    success: true,
    message: 'If an account exists for this email, a reset code has been sent.',
    ...(result.devToken ? { devResetToken: result.devToken } : {}),
  });
}

export async function resetPasswordWithToken(req: Request, res: Response): Promise<void> {
  const input = body<{ token: string; password: string }>(req);
  await resetPassword(input.token, input.password, req);
  sendOk(res, 'Password updated. Sign in with your new password.');
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await getMe(currentUserId(req));
  sendData(res, user);
}

export async function updatePassword(req: Request, res: Response): Promise<void> {
  const input = body<{ currentPassword: string; newPassword: string }>(req);
  const result = await changePassword(
    currentUserId(req),
    input.currentPassword,
    input.newPassword,
    req,
  );
  sendData(res, sessionPayload(result));
}

export async function sessions(req: Request, res: Response): Promise<void> {
  const rows = await listSessions(currentUserId(req), req.auth?.sessionId);
  sendData(res, rows);
}

export async function revokeOneSession(req: Request, res: Response): Promise<void> {
  const familyId = String(req.params.familyId ?? '');
  if (!familyId) throw Errors.badRequest('Session id is required.');
  await revokeSession(currentUserId(req), familyId);
  sendOk(res, 'Session signed out.');
}

export async function revokeEverySession(req: Request, res: Response): Promise<void> {
  await revokeAllSessions(currentUserId(req));
  sendOk(res, 'All other sessions were signed out.');
}

export async function deleteAccount(req: Request, res: Response): Promise<void> {
  await deleteAccountData(currentUserId(req));
  sendOk(res, 'Your account has been deactivated.');
}
