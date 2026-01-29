import type { Request, Response } from 'express';
import { getWalletForGroup, postAdjustment, verifyGroupWallet } from '../services/wallet.service';
import { getAuthedContext } from '../middleware/group';
import { body } from '../middleware/validate';
import { sendData } from '../utils/api';
import { Errors } from '../utils/errors';

export async function get(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(res, await getWalletForGroup(String(ctx.group._id)));
}

export async function adjust(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const key = req.idempotencyKey;
  if (!key) throw Errors.badRequest('Idempotency-Key is required.');
  const input = body<{ direction: 'IN' | 'OUT'; amountMinor: number; reason: string }>(req);
  const result = await postAdjustment({
    group: ctx.group,
    actorId: String(ctx.user._id),
    input,
    idempotencyKey: key,
    req,
  });
  sendData(res, result.transaction, result.replayed ? 200 : 201, { replayed: result.replayed });
}

export async function verify(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(res, await verifyGroupWallet(String(ctx.group._id)));
}
