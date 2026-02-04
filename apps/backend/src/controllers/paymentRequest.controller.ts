import type { Request, Response } from 'express';
import type {
  CreatePaymentRequestInput,
  PaymentRequestStatus,
} from '@hostelmate/shared';
import {
  cancelPaymentRequest,
  createPaymentRequest,
  listPaymentRequests,
  reviewPaymentRequest,
} from '../services/paymentRequest.service';
import { getAuthedContext } from '../middleware/group';
import { body, query } from '../middleware/validate';
import { sendData, sendOk, sendPaginated } from '../utils/api';
import { Errors } from '../utils/errors';

export async function list(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const params = query<{
    page?: number;
    limit?: number;
    status?: PaymentRequestStatus;
    memberId?: string;
  }>(req);
  const result = await listPaymentRequests({
    groupId: String(ctx.group._id),
    actorId: String(ctx.user._id),
    role: ctx.role,
    query: params,
  });
  sendPaginated(res, result.items, result.meta);
}

export async function create(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const key = req.idempotencyKey;
  if (!key) throw Errors.badRequest('Idempotency-Key is required.');
  const result = await createPaymentRequest({
    group: ctx.group,
    actorId: String(ctx.user._id),
    input: body<CreatePaymentRequestInput>(req),
    idempotencyKey: key,
    req,
  });
  sendData(res, result, result.replayed ? 200 : 201);
}

export async function review(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const key = req.idempotencyKey;
  if (!key) throw Errors.badRequest('Idempotency-Key is required.');
  const input = body<{ action: 'APPROVE' | 'REJECT'; reason?: string; occurredAt?: string }>(req);
  const result = await reviewPaymentRequest({
    group: ctx.group,
    actorId: String(ctx.user._id),
    requestId: String(req.params.requestId ?? ''),
    action: input.action,
    reason: input.reason,
    occurredAt: input.occurredAt,
    idempotencyKey: key,
    req,
  });
  sendData(res, result, result.replayed ? 200 : 200);
}

export async function cancel(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  await cancelPaymentRequest({
    group: ctx.group,
    actorId: String(ctx.user._id),
    requestId: String(req.params.requestId ?? ''),
    req,
  });
  sendOk(res, 'Payment request cancelled.');
}
