import type { Request, Response } from 'express';
import { getMe, updateProfile } from '../services/user.service';
import {
  registerPushToken,
  removePushToken,
} from '../services/notification.service';
import { sendData, sendOk } from '../utils/api';
import { body } from '../middleware/validate';
import { Errors } from '../utils/errors';

type UpdateProfilePayload = {
  name?: string;
  phone?: string;
  avatarUrl?: string;
};

function userId(req: Request): string {
  const user = req.auth?.user;
  if (!user) throw Errors.unauthorized();
  return String(user._id);
}

export async function profile(req: Request, res: Response): Promise<void> {
  sendData(res, await getMe(userId(req)));
}

export async function updateMe(req: Request, res: Response): Promise<void> {
  const input = body<UpdateProfilePayload>(req);
  sendData(res, await updateProfile(userId(req), input));
}

export async function addPushToken(req: Request, res: Response): Promise<void> {
  const input = body<{ token: string; platform?: string; deviceId?: string }>(req);
  await registerPushToken(userId(req), input.token, input.platform, input.deviceId);
  sendOk(res, 'Push notifications enabled.');
}

export async function deletePushToken(req: Request, res: Response): Promise<void> {
  const input = body<{ token: string }>(req);
  await removePushToken(userId(req), input.token);
  sendOk(res, 'Push notifications disabled.');
}
