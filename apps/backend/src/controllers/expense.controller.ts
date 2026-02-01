import type { Request, Response } from 'express';
import type { RecordExpenseInput } from '@hostelmate/shared';
import {
  getExpense,
  listExpenses,
  recordExpense,
  reverseExpense,
} from '../services/expense.service';
import { getAuthedContext } from '../middleware/group';
import { body, query } from '../middleware/validate';
import { sendData, sendPaginated } from '../utils/api';
import { Errors } from '../utils/errors';

export async function list(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const params = query<{
    page?: number;
    limit?: number;
    categoryId?: string;
    from?: string;
    to?: string;
    q?: string;
  }>(req);
  const result = await listExpenses({ groupId: String(ctx.group._id), query: params });
  sendPaginated(res, result.items, result.meta);
}

export async function detail(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  sendData(
    res,
    await getExpense(String(ctx.group._id), String(req.params.expenseId ?? '')),
  );
}

export async function create(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const key = req.idempotencyKey;
  if (!key) throw Errors.badRequest('Idempotency-Key is required.');
  const result = await recordExpense({
    group: ctx.group,
    actorId: String(ctx.user._id),
    input: body<RecordExpenseInput>(req),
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
  const result = await reverseExpense({
    group: ctx.group,
    actorId: String(ctx.user._id),
    actorRole: ctx.role,
    expenseId: String(req.params.expenseId ?? ''),
    reason: input.reason,
    idempotencyKey: key,
    req,
  });
  sendData(res, result.transaction);
}
