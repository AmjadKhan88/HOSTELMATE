import type { Request, Response } from 'express';
import type {
  CreatePeriodInput,
  RecordContributionInput,
} from '@hostelmate/shared';
import {
  closeContributionPeriod,
  createContributionPeriod,
  getContributionDetail,
  getPeriodDetail,
  listContributions,
  listPeriods,
  recordContribution,
  reverseContribution,
  updateContributionPeriod,
} from '../services/contribution.service';
import { getAuthedContext } from '../middleware/group';
import { body, query } from '../middleware/validate';
import { sendData, sendPaginated } from '../utils/api';
import { Errors } from '../utils/errors';

export async function periods(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(res, await listPeriods(String(ctx.group._id)));
}

export async function periodDetail(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(
    res,
    await getPeriodDetail(String(ctx.group._id), String(req.params.periodId ?? '')),
  );
}

export async function createPeriod(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const data = await createContributionPeriod({
    group: ctx.group,
    actorId: String(ctx.user._id),
    input: body<CreatePeriodInput>(req),
    req,
  });
  sendData(res, data, 201);
}

export async function updatePeriod(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const input = body<{ title?: string; deadline?: string; status?: 'OPEN' | 'CLOSED' }>(req);
  const data = await updateContributionPeriod({
    group: ctx.group,
    actorId: String(ctx.user._id),
    periodId: String(req.params.periodId ?? ''),
    input,
    req,
  });
  sendData(res, data);
}

export async function closePeriod(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const data = await closeContributionPeriod({
    group: ctx.group,
    actorId: String(ctx.user._id),
    periodId: String(req.params.periodId ?? ''),
    req,
  });
  sendData(res, data);
}

export async function contributions(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const params = query<{
    page?: number;
    limit?: number;
    memberId?: string;
    periodId?: string;
    status?: 'POSTED' | 'REVERSED';
    from?: string;
    to?: string;
  }>(req);
  const result = await listContributions({ groupId: String(ctx.group._id), query: params });
  sendPaginated(res, result.items, result.meta);
}

export async function contributionDetail(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(
    res,
    await getContributionDetail(
      String(ctx.group._id),
      String(req.params.contributionId ?? ''),
    ),
  );
}

export async function record(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const key = req.idempotencyKey;
  if (!key) throw Errors.badRequest('Idempotency-Key is required.');
  const result = await recordContribution({
    group: ctx.group,
    actorId: String(ctx.user._id),
    input: body<RecordContributionInput>(req),
    idempotencyKey: key,
    req,
  });
  sendData(res, result, result.replayed ? 200 : 201);
}

export async function reverse(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const input = body<{ reason: string }>(req);
  const key = req.idempotencyKey;
  if (!key) throw Errors.badRequest('Idempotency-Key is required.');
  const result = await reverseContribution({
    group: ctx.group,
    actorId: String(ctx.user._id),
    actorRole: ctx.role,
    contributionId: String(req.params.contributionId ?? ''),
    reason: input.reason,
    idempotencyKey: key,
    req,
  });
  sendData(res, result.transaction);
}
