import { Types } from 'mongoose';
import type { Request } from 'express';
import { formatMoney } from '@hostelmate/shared';
import { Wallet } from '../models/wallet.model';
import { Errors } from '../utils/errors';
import { withTransaction } from '../utils/transaction';
import {
  appendLedgerEntry,
  findIdempotentTransaction,
  verifyWallet,
} from './ledger.service';
import { recordAudit } from './audit.service';
import { notifyAdmins } from './notification.service';
import { serializeWallet, serializeTransaction } from './serializers';
import { loadMembersWithStats } from './memberStats.service';

type AnyDoc = Record<string, any>;

export async function getWalletForGroup(groupId: string) {
  const wallet = await Wallet.findOne({ groupId: new Types.ObjectId(groupId) }).lean();
  if (!wallet) throw Errors.internal('Group wallet is missing.');
  const { members } = await loadMembersWithStats(groupId);
  const pending = members.reduce((total, member) => total + member.stats.remainingMinor, 0);
  return serializeWallet(wallet, pending);
}

export async function postAdjustment(params: {
  group: AnyDoc;
  actorId: string;
  input: { direction: 'IN' | 'OUT'; amountMinor: number; reason: string };
  idempotencyKey: string;
  req: Request;
}) {
  const replay = await findIdempotentTransaction(String(params.group._id), params.idempotencyKey);
  if (replay) {
    return { transaction: serializeTransaction(replay), replayed: true };
  }

  const transaction = await withTransaction(async (session) =>
    appendLedgerEntry({
      groupId: params.group._id,
      type: 'ADJUSTMENT',
      direction: params.input.direction,
      amountMinor: params.input.amountMinor,
      currency: params.group.currency,
      description: `Manual adjustment · ${params.input.reason}`,
      occurredAt: new Date(),
      recordedById: params.actorId,
      adjustmentReason: params.input.reason,
      idempotencyKey: params.idempotencyKey,
      session,
    }),
  );

  await recordAudit({
    groupId: params.group._id,
    actorId: params.actorId,
    action: 'ADJUSTMENT_POSTED',
    entityType: 'Transaction',
    entityId: String(transaction._id),
    reason: params.input.reason,
    metadata: {
      direction: params.input.direction,
      amountMinor: params.input.amountMinor,
      reference: transaction.reference,
    },
    req: params.req,
  });

  await notifyAdmins(params.group._id, {
    type: 'GENERAL',
    title: 'Wallet adjustment posted',
    body: `${formatMoney(params.input.amountMinor, params.group.currency)} adjustment (${params.input.direction}). Reason: ${params.input.reason}`,
    data: { groupId: String(params.group._id) },
    excludeUserId: params.actorId,
  });

  return { transaction: serializeTransaction(transaction), replayed: false };
}

export async function verifyGroupWallet(groupId: string) {
  return verifyWallet(groupId);
}
