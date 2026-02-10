import type { Request, Response } from 'express';
import type { AppointAdminInput } from '@hostelmate/shared';
import {
  appointAdmin,
  getAdminOverview,
  revokeAdmin,
  transferOwnership,
} from '../services/admin.service';
import { getAuthedContext } from '../middleware/group';
import { body } from '../middleware/validate';
import { sendData } from '../utils/api';

export async function overview(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(res, await getAdminOverview(ctx.group));
}

export async function appoint(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const result = await appointAdmin({
    group: ctx.group,
    actorId: String(ctx.user._id),
    actorRole: ctx.role,
    input: body<AppointAdminInput>(req),
    req,
  });
  sendData(res, result);
}

export async function revoke(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const input = body<{ memberId: string; reason: string }>(req);
  const result = await revokeAdmin({
    group: ctx.group,
    actorId: String(ctx.user._id),
    actorRole: ctx.role,
    memberId: input.memberId,
    reason: input.reason,
    req,
  });
  sendData(res, result);
}

export async function transfer(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const input = body<{ memberId: string; confirmText: string; reason?: string }>(req);
  const result = await transferOwnership({
    group: ctx.group,
    actorId: String(ctx.user._id),
    memberId: input.memberId,
    confirmText: input.confirmText,
    reason: input.reason,
    req,
  });
  sendData(res, result);
}
