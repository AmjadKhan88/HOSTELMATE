import { Types } from 'mongoose';
import { Transaction } from '../models/transaction.model';
import { Wallet } from '../models/wallet.model';
import { env } from '../config/env';
import { getEffectBefore } from './ledger.service';
import { Errors } from '../utils/errors';

export interface FlowTotals {
  contributionsMinor: number;
  expensesMinor: number;
  adjustmentsMinor: number;
  netMinor: number;
  transactionCount: number;
}

export async function getFlowTotals(
  groupId: string | Types.ObjectId,
  from: Date,
  to: Date,
): Promise<FlowTotals> {
  const groupObjectId = new Types.ObjectId(String(groupId));
  const rows = await Transaction.aggregate([
    { $match: { groupId: groupObjectId, occurredAt: { $gte: from, $lte: to } } },
    {
      $group: {
        _id: null,
        contributionsMinor: {
          $sum: {
            $switch: {
              branches: [
                {
                  case: { $eq: ['$type', 'CONTRIBUTION'] },
                  then: '$amountMinor',
                },
                {
                  case: {
                    $and: [{ $eq: ['$type', 'REVERSAL'] }, { $eq: ['$adjusts', 'CONTRIBUTION'] }],
                  },
                  then: { $multiply: ['$amountMinor', -1] },
                },
              ],
              default: 0,
            },
          },
        },
        expensesMinor: {
          $sum: {
            $switch: {
              branches: [
                { case: { $eq: ['$type', 'EXPENSE'] }, then: '$amountMinor' },
                {
                  case: {
                    $and: [{ $eq: ['$type', 'REVERSAL'] }, { $eq: ['$adjusts', 'EXPENSE'] }],
                  },
                  then: { $multiply: ['$amountMinor', -1] },
                },
              ],
              default: 0,
            },
          },
        },
        adjustmentsMinor: {
          $sum: {
            $cond: [
              { $eq: ['$type', 'ADJUSTMENT'] },
              {
                $cond: [
                  { $eq: ['$direction', 'IN'] },
                  '$amountMinor',
                  { $multiply: ['$amountMinor', -1] },
                ],
              },
              0,
            ],
          },
        },
        netMinor: {
          $sum: {
            $cond: [
              { $eq: ['$direction', 'IN'] },
              '$amountMinor',
              { $multiply: ['$amountMinor', -1] },
            ],
          },
        },
        transactionCount: { $sum: 1 },
      },
    },
  ]);
  const row = rows[0];
  return {
    contributionsMinor: row?.contributionsMinor ?? 0,
    expensesMinor: row?.expensesMinor ?? 0,
    adjustmentsMinor: row?.adjustmentsMinor ?? 0,
    netMinor: row?.netMinor ?? 0,
    transactionCount: row?.transactionCount ?? 0,
  };
}

export async function getOpeningBalance(
  groupId: string | Types.ObjectId,
  from: Date,
): Promise<number> {
  const wallet = await Wallet.findOne({ groupId: new Types.ObjectId(String(groupId)) }).lean();
  if (!wallet) throw Errors.notFound('Group wallet not found.');
  const effectBefore = await getEffectBefore(wallet.groupId, from);
  return wallet.openingBalanceMinor + effectBefore;
}

export async function getCategoryBreakdown(
  groupId: string | Types.ObjectId,
  from: Date,
  to: Date,
) {
  const groupObjectId = new Types.ObjectId(String(groupId));
  return Transaction.aggregate([
    {
      $match: {
        groupId: groupObjectId,
        occurredAt: { $gte: from, $lte: to },
        $or: [{ type: 'EXPENSE' }, { type: 'REVERSAL', adjusts: 'EXPENSE' }],
      },
    },
    {
      $group: {
        _id: '$categoryId',
        name: { $last: '$categoryName' },
        color: { $last: '$categoryColor' },
        icon: { $last: '$categoryIcon' },
        amountMinor: {
          $sum: {
            $cond: [
              { $eq: ['$type', 'EXPENSE'] },
              '$amountMinor',
              { $multiply: ['$amountMinor', -1] },
            ],
          },
        },
        count: {
          $sum: {
            $cond: [{ $eq: ['$type', 'EXPENSE'] }, 1, -1],
          },
        },
      },
    },
    { $match: { amountMinor: { $gt: 0 } } },
    { $sort: { amountMinor: -1 } },
  ]);
}

export async function getMemberContributionTotals(
  groupId: string | Types.ObjectId,
  from: Date,
  to: Date,
) {
  const groupObjectId = new Types.ObjectId(String(groupId));
  return Transaction.aggregate([
    {
      $match: {
        groupId: groupObjectId,
        occurredAt: { $gte: from, $lte: to },
        memberId: { $ne: null },
        $or: [{ type: 'CONTRIBUTION' }, { type: 'REVERSAL', adjusts: 'CONTRIBUTION' }],
      },
    },
    {
      $group: {
        _id: '$memberId',
        amountMinor: {
          $sum: {
            $cond: [
              { $eq: ['$type', 'CONTRIBUTION'] },
              '$amountMinor',
              { $multiply: ['$amountMinor', -1] },
            ],
          },
        },
        count: {
          $sum: {
            $cond: [{ $eq: ['$type', 'CONTRIBUTION'] }, 1, -1],
          },
        },
      },
    },
    { $match: { amountMinor: { $gt: 0 } } },
    { $sort: { amountMinor: -1 } },
  ]);
}

export async function getDailyFlows(
  groupId: string | Types.ObjectId,
  from: Date,
  to: Date,
) {
  const groupObjectId = new Types.ObjectId(String(groupId));
  return Transaction.aggregate([
    { $match: { groupId: groupObjectId, occurredAt: { $gte: from, $lte: to } } },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$occurredAt',
            timezone: env.APP_TIMEZONE,
          },
        },
        contributionsMinor: {
          $sum: {
            $switch: {
              branches: [
                { case: { $eq: ['$type', 'CONTRIBUTION'] }, then: '$amountMinor' },
                {
                  case: {
                    $and: [{ $eq: ['$type', 'REVERSAL'] }, { $eq: ['$adjusts', 'CONTRIBUTION'] }],
                  },
                  then: { $multiply: ['$amountMinor', -1] },
                },
              ],
              default: 0,
            },
          },
        },
        expensesMinor: {
          $sum: {
            $switch: {
              branches: [
                { case: { $eq: ['$type', 'EXPENSE'] }, then: '$amountMinor' },
                {
                  case: {
                    $and: [{ $eq: ['$type', 'REVERSAL'] }, { $eq: ['$adjusts', 'EXPENSE'] }],
                  },
                  then: { $multiply: ['$amountMinor', -1] },
                },
              ],
              default: 0,
            },
          },
        },
        netMinor: {
          $sum: {
            $cond: [
              { $eq: ['$direction', 'IN'] },
              '$amountMinor',
              { $multiply: ['$amountMinor', -1] },
            ],
          },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);
}
