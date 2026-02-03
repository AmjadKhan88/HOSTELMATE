import type { Request, Response } from 'express';
import type { TransactionQueryInput } from '@hostelmate/shared';
import {
  getTransactionDetail,
  listTransactions,
} from '../services/transaction.service';
import { getAuthedContext } from '../middleware/group';
import { query } from '../middleware/validate';
import { sendData, sendPaginated } from '../utils/api';

export async function list(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const params = query<TransactionQueryInput>(req);
  const result = await listTransactions(String(ctx.group._id), params);
  sendPaginated(res, result.items, result.meta);
}

export async function detail(req: Request, res: Response): Promise<void> {
  const ctx = getAuthedContext(req);
  const transaction = await getTransactionDetail({
    groupId: String(ctx.group._id),
    transactionId: String(req.params.transactionId ?? ''),
    role: ctx.role,
  });
  sendData(res, transaction);
}
