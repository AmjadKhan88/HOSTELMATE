import { Types } from 'mongoose';
import type { Request } from 'express';
import {
  formatMoney,
  type EffectiveRole,
  type RecordExpenseInput,
} from '@hostelmate/shared';
import { Expense } from '../models/expense.model';
import { ExpenseCategory } from '../models/expenseCategory.model';
import { GroupMembership } from '../models/membership.model';
import { Transaction } from '../models/transaction.model';
import { User } from '../models/user.model';
import { Errors, isDuplicateKeyError } from '../utils/errors';
import { assertNotFuture, buildMeta, getPaging, parseDate } from '../utils/api';
import { withTransaction } from '../utils/transaction';
import { appendLedgerEntry, findIdempotentTransaction, reverseLedgerEntry } from './ledger.service';
import { recordAudit } from './audit.service';
import { notifyGroup, notifyUsers } from './notification.service';
import { serializeExpense, serializeTransaction } from './serializers';

type AnyDoc = Record<string, any>;

async function serializeExpenseById(id: string): Promise<AnyDoc | null> {
  const expense = await Expense.findById(id)
    .populate('purchasedById', 'name username avatarUrl')
    .populate('recordedBy', 'name username avatarUrl')
    .populate('transactionId', 'reference')
    .lean();
  if (!expense) return null;
  return serializeExpense({
    ...expense,
    reference: (expense.transactionId as AnyDoc | null)?.reference ?? null,
  });
}

async function replayExpense(groupId: string, idempotencyKey: string) {
  const existing = await findIdempotentTransaction(groupId, idempotencyKey);
  if (!existing?.expenseId) return null;
  return serializeExpenseById(String(existing.expenseId));
}

export async function recordExpense(params: {
  group: AnyDoc;
  actorId: string;
  input: RecordExpenseInput;
  idempotencyKey: string;
  req: Request;
}) {
  const replay = await replayExpense(String(params.group._id), params.idempotencyKey);
  if (replay) return { expense: replay, replayed: true };

  const category = await ExpenseCategory.findOne({
    _id: params.input.categoryId,
    groupId: params.group._id,
    isActive: true,
  }).lean();
  if (!category) {
    throw Errors.validation('Select an active expense category.', { field: 'categoryId' });
  }

  const purchaser = await User.findById(params.input.purchasedById).lean();
  if (!purchaser) throw Errors.validation('Select who made the purchase.', {
    field: 'purchasedById',
  });
  const purchaserMembership = await GroupMembership.findOne({
    groupId: params.group._id,
    userId: params.input.purchasedById,
    status: 'ACTIVE',
  }).lean();
  if (!purchaserMembership) {
    throw Errors.validation('The purchaser must be an active member of this hostel.', {
      field: 'purchasedById',
    });
  }

  const purchasedAt = parseDate(params.input.purchasedAt, 'purchase date');
  assertNotFuture(purchasedAt, 'Purchase date');

  const receiptThreshold = Number(params.group.settings?.receiptRequiredAboveMinor ?? 0);
  if (receiptThreshold > 0 && params.input.amountMinor > receiptThreshold && !params.input.receiptUrl) {
    throw Errors.validation(
      `A receipt is required for expenses above ${formatMoney(receiptThreshold, params.group.currency)}.`,
      { field: 'receiptUrl' },
    );
  }

  let expenseId = '';
  try {
    const result = await withTransaction(async (session) => {
      const raceReplay = await replayExpense(String(params.group._id), params.idempotencyKey);
      if (raceReplay) return { replayed: true, expense: raceReplay };

      const [expense] = await Expense.create(
        [
          {
            groupId: params.group._id,
            amountMinor: params.input.amountMinor,
            currency: params.group.currency,
            categoryId: category._id,
            categoryName: category.name,
            categoryIcon: category.icon,
            categoryColor: category.color,
            description: params.input.description,
            purchasedAt,
            purchasedById: purchaser._id,
            recordedBy: new Types.ObjectId(params.actorId),
            paymentMethod: params.input.paymentMethod ?? null,
            receiptUrl: params.input.receiptUrl || null,
            status: 'POSTED',
            idempotencyKey: params.idempotencyKey,
          },
        ],
        { session },
      );

      const transaction = await appendLedgerEntry({
        groupId: params.group._id,
        type: 'EXPENSE',
        direction: 'OUT',
        amountMinor: params.input.amountMinor,
        currency: params.group.currency,
        description: params.input.description,
        occurredAt: purchasedAt,
        recordedById: params.actorId,
        memberId: purchaser._id,
        categoryId: category._id,
        categoryName: category.name,
        categoryIcon: category.icon,
        categoryColor: category.color,
        receiptUrl: params.input.receiptUrl || null,
        paymentMethod: params.input.paymentMethod ?? null,
        expenseId: expense._id,
        idempotencyKey: params.idempotencyKey,
        session,
      });

      expense.transactionId = transaction._id;
      await expense.save({ session });

      await recordAudit(
        {
          groupId: params.group._id,
          actorId: params.actorId,
          action: 'EXPENSE_RECORDED',
          entityType: 'Expense',
          entityId: String(expense._id),
          metadata: {
            amountMinor: expense.amountMinor,
            category: category.name,
            purchaserId: String(purchaser._id),
            transactionId: String(transaction._id),
          },
        },
        session,
      );

      expenseId = String(expense._id);
      return { replayed: false, expense };
    });

    if (result.replayed) {
      return { expense: result.expense, replayed: true };
    }
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const existing = await replayExpense(String(params.group._id), params.idempotencyKey);
      if (existing) return { expense: existing, replayed: true };
      throw Errors.duplicateRequest('This expense was already recorded.');
    }
    throw error;
  }

  const serialized = await serializeExpenseById(expenseId);
  if (!serialized) throw Errors.internal('Could not load the recorded expense.');

  if (params.group.settings?.notifications?.onExpense ?? true) {
    await notifyGroup(params.group._id, {
      type: 'EXPENSE_ADDED',
      title: 'New expense added',
      body: `${formatMoney(params.input.amountMinor, params.group.currency)} · ${params.input.description} (${category.name})`,
      data: { groupId: String(params.group._id), expenseId },
      excludeUserId: params.actorId,
    });
  }

  return { expense: serialized, replayed: false };
}

export async function listExpenses(params: {
  groupId: string;
  query: {
    page?: number;
    limit?: number;
    categoryId?: string;
    from?: string;
    to?: string;
    q?: string;
  };
}) {
  const { page, limit, skip } = getPaging(params.query);
  const filter: Record<string, unknown> = { groupId: new Types.ObjectId(params.groupId) };
  if (params.query.categoryId) filter.categoryId = new Types.ObjectId(params.query.categoryId);
  if (params.query.from || params.query.to) {
    filter.purchasedAt = {
      ...(params.query.from ? { $gte: parseDate(params.query.from, 'from') } : {}),
      ...(params.query.to ? { $lte: parseDate(params.query.to, 'to') } : {}),
    };
  }
  if (params.query.q) {
    filter.description = { $regex: params.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  }

  const [total, rows] = await Promise.all([
    Expense.countDocuments(filter),
    Expense.find(filter)
      .sort({ purchasedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('purchasedById', 'name username avatarUrl')
      .populate('recordedBy', 'name username avatarUrl')
      .populate('transactionId', 'reference')
      .lean(),
  ]);

  return {
    items: rows.map((row) =>
      serializeExpense({
        ...row,
        reference: (row.transactionId as AnyDoc | null)?.reference ?? null,
      }),
    ),
    meta: buildMeta(page, limit, total),
  };
}

export async function getExpense(groupId: string, expenseId: string) {
  const expense = await Expense.findOne({
    _id: expenseId,
    groupId: new Types.ObjectId(groupId),
  })
    .populate('purchasedById', 'name username avatarUrl')
    .populate('recordedBy', 'name username avatarUrl')
    .populate('transactionId', 'reference')
    .lean();
  if (!expense) throw Errors.notFound('Expense not found.');
  return serializeExpense({
    ...expense,
    reference: (expense.transactionId as AnyDoc | null)?.reference ?? null,
  });
}

export async function reverseExpense(params: {
  group: AnyDoc;
  actorId: string;
  actorRole: EffectiveRole;
  expenseId: string;
  reason: string;
  idempotencyKey: string;
  req: Request;
}) {
  const expense = await Expense.findOne({
    _id: params.expenseId,
    groupId: params.group._id,
  }).lean();
  if (!expense) throw Errors.notFound('Expense not found.');
  const transaction = await Transaction.findOne({
    _id: expense.transactionId,
    groupId: params.group._id,
  }).lean();
  if (!transaction) throw Errors.internal('The ledger entry for this expense is missing.');
  const replay = await findIdempotentTransaction(String(params.group._id), params.idempotencyKey);
  if (replay) {
    if (String(replay.reversalOf ?? '') !== String(transaction._id)) {
      throw Errors.conflict('This Idempotency-Key was already used for another financial operation.');
    }
    return { transaction: serializeTransaction(replay), replayed: true };
  }
  if (expense.status === 'REVERSED' || transaction.status === 'REVERSED') {
    throw Errors.conflict('This expense has already been reversed.');
  }

  const isOwner = params.actorRole === 'OWNER';
  const isRecorder = String(expense.recordedBy) === params.actorId;
  const withinWindow =
    Date.now() - new Date(expense.createdAt).getTime() <= 24 * 60 * 60 * 1000;
  if (!isOwner && !(isRecorder && withinWindow)) {
    throw Errors.forbidden(
      'You can only reverse an expense you recorded within the last 24 hours.',
    );
  }

  let reversal: AnyDoc;
  try {
    reversal = await withTransaction(async (session) =>
      reverseLedgerEntry({
        groupId: String(params.group._id),
        transactionId: String(transaction._id),
        reason: params.reason,
        actorId: params.actorId,
        idempotencyKey: params.idempotencyKey,
        session,
      }),
    );
  } catch (error) {
    const racedReplay = await findIdempotentTransaction(String(params.group._id), params.idempotencyKey);
    if (racedReplay && String(racedReplay.reversalOf ?? '') === String(transaction._id)) {
      return { transaction: serializeTransaction(racedReplay), replayed: true };
    }
    throw error;
  }

  await notifyUsers({
    userIds: [expense.purchasedById],
    groupId: params.group._id,
    type: 'GENERAL',
    title: 'Expense reversed',
    body: `${formatMoney(expense.amountMinor, params.group.currency)} · ${expense.description} was reversed. Reason: ${params.reason}`,
    excludeUserId: params.actorId,
  });

  void params.req;
  return { transaction: serializeTransaction(reversal), replayed: false };
}
