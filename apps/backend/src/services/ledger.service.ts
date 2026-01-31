import { Types, type ClientSession } from 'mongoose';
import type {
  PaymentMethod,
  ReversalAdjusts,
  TransactionDirection,
  TransactionType,
} from '@hostelmate/shared';
import { Wallet } from '../models/wallet.model';
import { Transaction } from '../models/transaction.model';
import { Contribution } from '../models/contribution.model';
import { Expense } from '../models/expense.model';
import { Errors } from '../utils/errors';
import { recordAudit } from './audit.service';

type AnyDoc = Record<string, any>;

export interface LedgerEntryInput {
  groupId: Types.ObjectId | string;
  type: Exclude<TransactionType, 'REVERSAL'>;
  direction: TransactionDirection;
  amountMinor: number;
  currency: string;
  description: string;
  occurredAt: Date;
  recordedById: Types.ObjectId | string;
  memberId?: Types.ObjectId | string | null;
  categoryId?: Types.ObjectId | string | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  categoryColor?: string | null;
  receiptUrl?: string | null;
  paymentMethod?: PaymentMethod | null;
  contributionId?: Types.ObjectId | string | null;
  expenseId?: Types.ObjectId | string | null;
  periodId?: Types.ObjectId | string | null;
  adjustmentReason?: string | null;
  idempotencyKey?: string | null;
  allowNegative?: boolean;
  session: ClientSession;
}

function referenceFor(sequence: number, date: Date): string {
  return `HM-${date.getFullYear()}-${String(sequence).padStart(6, '0')}`;
}

function toId(value: Types.ObjectId | string | null | undefined): Types.ObjectId | null {
  if (!value) return null;
  return new Types.ObjectId(String(value));
}

export async function findIdempotentTransaction(
  groupId: string,
  idempotencyKey?: string | null,
) {
  if (!idempotencyKey) return null;
  return Transaction.findOne({
    groupId: new Types.ObjectId(groupId),
    idempotencyKey,
  }).lean();
}

/**
 * Atomically applies a money movement to the wallet and appends the immutable
 * ledger entry. MUST be called inside a MongoDB session/transaction.
 */
export async function appendLedgerEntry(input: LedgerEntryInput): Promise<AnyDoc> {
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw Errors.validation('Amount must be a positive whole number of minor units.');
  }

  const delta = input.direction === 'IN' ? input.amountMinor : -input.amountMinor;
  const increments: Record<string, number> = {
    balanceMinor: delta,
    transactionCount: 1,
    lastSequence: 1,
  };

  if (input.type === 'CONTRIBUTION') {
    increments.contributionsMinor = input.amountMinor;
  } else if (input.type === 'EXPENSE') {
    increments.expensesMinor = input.amountMinor;
  } else {
    increments.adjustmentsMinor = delta;
  }

  const groupId = new Types.ObjectId(String(input.groupId));
  const filter = {
    groupId,
    ...(input.direction === 'OUT' && !input.allowNegative
      ? { balanceMinor: { $gte: input.amountMinor } }
      : {}),
  };

  const wallet = await Wallet.findOneAndUpdate(
    filter,
    { $inc: increments },
    { returnDocument: 'after', session: input.session },
  );

  if (!wallet) {
    const exists = await Wallet.exists({ groupId });
    if (!exists) throw Errors.internal('Group wallet is missing.');
    throw Errors.insufficientFunds(
      'This expense is larger than the available group balance. Record contributions first.',
    );
  }

  const [transaction] = await Transaction.create(
    [
      {
        groupId: wallet.groupId,
        reference: referenceFor(wallet.lastSequence, input.occurredAt),
        sequence: wallet.lastSequence,
        type: input.type,
        direction: input.direction,
        amountMinor: input.amountMinor,
        currency: input.currency,
        balanceAfterMinor: wallet.balanceMinor,
        status: 'POSTED',
        description: input.description,
        occurredAt: input.occurredAt,
        recordedById: new Types.ObjectId(String(input.recordedById)),
        memberId: toId(input.memberId),
        categoryId: toId(input.categoryId),
        categoryName: input.categoryName ?? null,
        categoryIcon: input.categoryIcon ?? null,
        categoryColor: input.categoryColor ?? null,
        receiptUrl: input.receiptUrl ?? null,
        paymentMethod: input.paymentMethod ?? null,
        contributionId: toId(input.contributionId),
        expenseId: toId(input.expenseId),
        periodId: toId(input.periodId),
        adjustmentReason: input.adjustmentReason ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
      },
    ],
    { session: input.session },
  );

  return transaction;
}

/**
 * Reverses a posted ledger entry. The original is marked REVERSED (never
 * deleted) and a new REVERSAL entry is appended with a linked audit trail.
 */
export async function reverseLedgerEntry(params: {
  groupId: string;
  transactionId: string;
  reason: string;
  actorId: string;
  idempotencyKey: string;
  session: ClientSession;
}): Promise<AnyDoc> {
  const groupObjectId = new Types.ObjectId(params.groupId);
  const marked = await Transaction.findOneAndUpdate(
    {
      _id: params.transactionId,
      groupId: groupObjectId,
      status: 'POSTED',
      type: { $in: ['CONTRIBUTION', 'EXPENSE'] },
    },
    { $set: { status: 'REVERSED' } },
    { returnDocument: 'after', session: params.session },
  );
  if (!marked) {
    throw Errors.conflict('This transaction cannot be reversed or was already reversed.');
  }

  const direction: TransactionDirection = marked.direction === 'IN' ? 'OUT' : 'IN';
  const amount = marked.amountMinor;
  const delta = direction === 'IN' ? amount : -amount;

  const increments: Record<string, number> = {
    balanceMinor: delta,
    transactionCount: 1,
    lastSequence: 1,
  };
  if (marked.type === 'CONTRIBUTION') {
    increments.contributionsMinor = -amount;
  } else if (marked.type === 'EXPENSE') {
    increments.expensesMinor = -amount;
  } else {
    increments.adjustmentsMinor = marked.direction === 'IN' ? -amount : amount;
  }

  const wallet = await Wallet.findOneAndUpdate(
    { groupId: groupObjectId },
    { $inc: increments },
    { returnDocument: 'after', session: params.session },
  );
  if (!wallet) throw Errors.internal('Group wallet is missing.');

  const [reversal] = await Transaction.create(
    [
      {
        groupId: groupObjectId,
        reference: referenceFor(wallet.lastSequence, new Date()),
        sequence: wallet.lastSequence,
        type: 'REVERSAL',
        direction,
        amountMinor: amount,
        currency: marked.currency,
        balanceAfterMinor: wallet.balanceMinor,
        status: 'POSTED',
        description: `Reversal of ${marked.reference} — ${marked.description}`,
        occurredAt: new Date(),
        recordedById: new Types.ObjectId(String(params.actorId)),
        memberId: marked.memberId ?? null,
        categoryId: marked.categoryId ?? null,
        categoryName: marked.categoryName ?? null,
        categoryIcon: marked.categoryIcon ?? null,
        categoryColor: marked.categoryColor ?? null,
        paymentMethod: marked.paymentMethod ?? null,
        periodId: marked.periodId ?? null,
        reversalOf: marked._id,
        relatedTransactionId: marked._id,
        adjusts: marked.type as ReversalAdjusts,
        reversalReason: params.reason,
        idempotencyKey: params.idempotencyKey,
      },
    ],
    { session: params.session },
  );

  if (marked.contributionId) {
    await Contribution.updateOne(
      { _id: marked.contributionId, groupId: groupObjectId },
      { $set: { status: 'REVERSED' } },
      { session: params.session },
    );
  }
  if (marked.expenseId) {
    await Expense.updateOne(
      { _id: marked.expenseId, groupId: groupObjectId },
      { $set: { status: 'REVERSED' } },
      { session: params.session },
    );
  }

  await recordAudit(
    {
      groupId: groupObjectId,
      actorId: params.actorId,
      action: marked.type === 'CONTRIBUTION' ? 'CONTRIBUTION_REVERSED' : 'EXPENSE_REVERSED',
      entityType: 'Transaction',
      entityId: String(marked._id),
      reason: params.reason,
      metadata: {
        reversalId: String(reversal._id),
        reversalReference: reversal.reference,
        amountMinor: amount,
      },
    },
    params.session,
  );

  return reversal;
}

export async function verifyWallet(groupId: string): Promise<{
  valid: boolean;
  cachedBalanceMinor: number;
  computedBalanceMinor: number;
  differenceMinor: number;
  transactionCount: number;
  checkedAt: string;
}> {
  const groupObjectId = new Types.ObjectId(groupId);
  const wallet = await Wallet.findOne({ groupId: groupObjectId }).lean();
  if (!wallet) throw Errors.notFound('Group wallet not found.');

  const rows = await Transaction.aggregate([
    { $match: { groupId: groupObjectId } },
    {
      $group: {
        _id: null,
        net: {
          $sum: {
            $cond: [{ $eq: ['$direction', 'IN'] }, '$amountMinor', { $multiply: ['$amountMinor', -1] }],
          },
        },
        count: { $sum: 1 },
        contributions: {
          $sum: {
            $cond: [
              { $eq: ['$type', 'CONTRIBUTION'] },
              '$amountMinor',
              {
                $cond: [
                  { $and: [{ $eq: ['$type', 'REVERSAL'] }, { $eq: ['$adjusts', 'CONTRIBUTION'] }] },
                  { $multiply: ['$amountMinor', -1] },
                  0,
                ],
              },
            ],
          },
        },
        expenses: {
          $sum: {
            $cond: [
              { $eq: ['$type', 'EXPENSE'] },
              '$amountMinor',
              {
                $cond: [
                  { $and: [{ $eq: ['$type', 'REVERSAL'] }, { $eq: ['$adjusts', 'EXPENSE'] }] },
                  { $multiply: ['$amountMinor', -1] },
                  0,
                ],
              },
            ],
          },
        },
        adjustments: {
          $sum: {
            $cond: [
              { $eq: ['$type', 'ADJUSTMENT'] },
              {
                $cond: [{ $eq: ['$direction', 'IN'] }, '$amountMinor', { $multiply: ['$amountMinor', -1] }],
              },
              0,
            ],
          },
        },
      },
    },
  ]);

  const row = rows[0] ?? { net: 0, count: 0, contributions: 0, expenses: 0, adjustments: 0 };
  const computedBalanceMinor = wallet.openingBalanceMinor + row.net;
  const valid =
    computedBalanceMinor === wallet.balanceMinor &&
    row.count === wallet.transactionCount &&
    row.contributions === wallet.contributionsMinor &&
    row.expenses === wallet.expensesMinor &&
    row.adjustments === wallet.adjustmentsMinor;

  return {
    valid,
    cachedBalanceMinor: wallet.balanceMinor,
    computedBalanceMinor,
    differenceMinor: wallet.balanceMinor - computedBalanceMinor,
    transactionCount: row.count,
    checkedAt: new Date().toISOString(),
  };
}

export async function getWalletSnapshot(groupId: string): Promise<AnyDoc | null> {
  return Wallet.findOne({ groupId: new Types.ObjectId(groupId) }).lean();
}

export async function getEffectBefore(
  groupId: Types.ObjectId,
  before: Date,
): Promise<number> {
  const rows = await Transaction.aggregate([
    { $match: { groupId, occurredAt: { $lt: before } } },
    {
      $group: {
        _id: null,
        net: {
          $sum: {
            $cond: [{ $eq: ['$direction', 'IN'] }, '$amountMinor', { $multiply: ['$amountMinor', -1] }],
          },
        },
      },
    },
  ]);
  return rows[0]?.net ?? 0;
}
