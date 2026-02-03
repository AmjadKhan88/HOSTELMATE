import { Types } from 'mongoose';
import type { EffectiveRole, TransactionDTO } from '@hostelmate/shared';
import { Transaction } from '../models/transaction.model';
import { AuditLog } from '../models/auditLog.model';
import { Errors } from '../utils/errors';
import { buildMeta, escapeRegex, getPaging, parseDate } from '../utils/api';
import { serializeAuditLog, serializeTransaction } from './serializers';

export interface TransactionQuery {
  page?: number;
  limit?: number;
  type?: 'CONTRIBUTION' | 'EXPENSE' | 'ADJUSTMENT' | 'REVERSAL';
  direction?: 'IN' | 'OUT';
  status?: 'POSTED' | 'REVERSED';
  categoryId?: string;
  memberId?: string;
  from?: string;
  to?: string;
  q?: string;
  sort?: 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
}

export async function listTransactions(groupId: string, query: TransactionQuery) {
  const { page, limit, skip } = getPaging(query);
  const filter: Record<string, unknown> = { groupId: new Types.ObjectId(groupId) };
  if (query.type) filter.type = query.type;
  if (query.direction) filter.direction = query.direction;
  if (query.status) filter.status = query.status;
  if (query.categoryId) filter.categoryId = new Types.ObjectId(query.categoryId);
  if (query.memberId) filter.memberId = new Types.ObjectId(query.memberId);
  if (query.from || query.to) {
    filter.occurredAt = {
      ...(query.from ? { $gte: parseDate(query.from, 'from') } : {}),
      ...(query.to ? { $lte: parseDate(query.to, 'to') } : {}),
    };
  }
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [
      { description: pattern },
      { reference: pattern },
      { categoryName: pattern },
    ];
  }

  const sort: Record<string, 1 | -1> =
    query.sort === 'oldest'
      ? { occurredAt: 1, sequence: 1 }
      : query.sort === 'amount_desc'
        ? { amountMinor: -1, sequence: -1 }
        : query.sort === 'amount_asc'
          ? { amountMinor: 1, sequence: 1 }
          : { occurredAt: -1, sequence: -1 };

  const [total, rows] = await Promise.all([
    Transaction.countDocuments(filter),
    Transaction.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('memberId', 'name username avatarUrl')
      .populate('recordedById', 'name username avatarUrl')
      .lean(),
  ]);

  return {
    items: rows.map(serializeTransaction),
    meta: buildMeta(page, limit, total),
  };
}

export async function getTransactionDetail(params: {
  groupId: string;
  transactionId: string;
  role: EffectiveRole;
}): Promise<TransactionDTO> {
  const transaction = await Transaction.findOne({
    _id: params.transactionId,
    groupId: new Types.ObjectId(params.groupId),
  })
    .populate('memberId', 'name username avatarUrl')
    .populate('recordedById', 'name username avatarUrl')
    .lean();
  if (!transaction) throw Errors.notFound('Transaction not found.');

  const dto = serializeTransaction(transaction);
  if (params.role !== 'MEMBER') {
    const audit = await AuditLog.find({
      groupId: new Types.ObjectId(params.groupId),
      $or: [
        { entityId: String(transaction._id), entityType: 'Transaction' },
        { 'metadata.transactionId': String(transaction._id) },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('actorId', 'name username avatarUrl')
      .lean();
    dto.auditTrail = audit.map(serializeAuditLog);
  }
  return dto;
}
