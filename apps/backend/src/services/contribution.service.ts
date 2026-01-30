import { Types, type ClientSession } from 'mongoose';
import type { Request } from 'express';
import {
  formatDate,
  formatMoney,
  type ContributionPeriodDTO,
  type EffectiveRole,
  type RecordContributionInput,
  type CreatePeriodInput,
  type PaymentMethod,
} from '@hostelmate/shared';
import { Contribution } from '../models/contribution.model';
import { ContributionPeriod } from '../models/contributionPeriod.model';
import { GroupMembership } from '../models/membership.model';
import { Group } from '../models/group.model';
import { Transaction } from '../models/transaction.model';
import { User } from '../models/user.model';
import { Errors, isDuplicateKeyError } from '../utils/errors';
import { assertNotFuture, buildMeta, getPaging, parseDate } from '../utils/api';
import { withTransaction } from '../utils/transaction';
import { appendLedgerEntry, findIdempotentTransaction, reverseLedgerEntry } from './ledger.service';
import { recordAudit } from './audit.service';
import { notifyGroup, notifyUsers } from './notification.service';
import {
  buildPeriodMemberStatuses,
  findActivePeriod,
  loadMembersWithStats,
} from './memberStats.service';
import {
  serializeContribution,
  serializePeriod,
  serializeTransaction,
} from './serializers';

type AnyDoc = Record<string, any>;

async function loadMembersAndUsers(groupId: string) {
  const memberships = await GroupMembership.find({ groupId: new Types.ObjectId(groupId), status: 'ACTIVE' })
    .sort({ joinedAt: 1 })
    .lean();
  const users = await User.find({ _id: { $in: memberships.map((m) => m.userId) } })
    .select('name username avatarUrl')
    .lean();
  return { memberships, users };
}

export async function enrichPeriod(
  period: AnyDoc,
  group: AnyDoc,
  withMembers: boolean,
  preloaded?: { memberships: AnyDoc[]; users: AnyDoc[] },
): Promise<ContributionPeriodDTO> {
  const { memberships, users } = preloaded ?? (await loadMembersAndUsers(String(period.groupId)));
  const memberStatuses = await buildPeriodMemberStatuses({ period, memberships, users });
  const expectedTotalMinor = memberStatuses.reduce((total, member) => total + member.expectedMinor, 0);
  const collectedTotalMinor = memberStatuses.reduce((total, member) => total + member.paidMinor, 0);
  const stats = {
    expectedTotalMinor,
    collectedTotalMinor,
    membersTotal: memberStatuses.length,
    paidCount: memberStatuses.filter((member) => member.status === 'PAID').length,
    partialCount: memberStatuses.filter((member) => member.status === 'PARTIAL').length,
    unpaidCount: memberStatuses.filter((member) => member.status === 'UNPAID').length,
    overdueCount: memberStatuses.filter((member) => member.status === 'OVERDUE').length,
  };
  return {
    ...serializePeriod(period),
    stats,
    ...(withMembers ? { members: memberStatuses } : {}),
  };
}

export async function listPeriods(groupId: string): Promise<ContributionPeriodDTO[]> {
  const group = await Group.findById(groupId).lean();
  if (!group) throw Errors.notFound('Hostel group not found.');
  const periods = await ContributionPeriod.find({ groupId: new Types.ObjectId(groupId) })
    .sort({ startsAt: -1 })
    .limit(36)
    .lean();
  const preloaded = await loadMembersAndUsers(groupId);
  const results: ContributionPeriodDTO[] = [];
  for (const period of periods) {
    results.push(await enrichPeriod(period, group, false, preloaded));
  }
  return results;
}

export async function getPeriodDetail(
  groupId: string,
  periodId: string,
): Promise<ContributionPeriodDTO> {
  const group = await Group.findById(groupId).lean();
  const period = await ContributionPeriod.findOne({
    _id: periodId,
    groupId: new Types.ObjectId(groupId),
  }).lean();
  if (!group || !period) throw Errors.notFound('Contribution period not found.');
  return enrichPeriod(period, group, true);
}

export async function getActivePeriodForGroup(groupId: string): Promise<AnyDoc | null> {
  return findActivePeriod(groupId);
}

export async function createContributionPeriod(params: {
  group: AnyDoc;
  actorId: string;
  input: CreatePeriodInput;
  req: Request;
}): Promise<ContributionPeriodDTO> {
  const startsAt = parseDate(params.input.startsAt, 'start date');
  const deadline = parseDate(params.input.deadline, 'deadline');
  if (deadline.getTime() < startsAt.getTime()) {
    throw Errors.validation('Deadline must be after the start date.', { field: 'deadline' });
  }

  const overrides: Array<{ memberId: string; amountMinor: number }> = params.input.overrides ?? [];
  if (overrides.length) {
    const userIds = overrides.map((override) => override.memberId);
    const activeCount = await GroupMembership.countDocuments({
      groupId: params.group._id,
      userId: { $in: userIds },
      status: 'ACTIVE',
    });
    if (activeCount !== new Set(userIds).size) {
      throw Errors.validation('Every override must reference an active member.', {
        field: 'overrides',
      });
    }
  }

  const period = await ContributionPeriod.create({
    groupId: params.group._id,
    title: params.input.title,
    periodType: params.input.periodType,
    defaultAmountMinor: params.input.defaultAmountMinor,
    currency: params.group.currency,
    startsAt,
    deadline,
    status: 'OPEN',
    overrides: overrides.map((override) => ({
      memberId: new Types.ObjectId(override.memberId),
      amountMinor: override.amountMinor,
    })),
    createdBy: new Types.ObjectId(params.actorId),
  });

  await recordAudit({
    groupId: params.group._id,
    actorId: params.actorId,
    action: 'PERIOD_CREATED',
    entityType: 'ContributionPeriod',
    entityId: String(period._id),
    metadata: {
      title: period.title,
      amountMinor: period.defaultAmountMinor,
      deadline,
      periodType: period.periodType,
    },
    req: params.req,
  });

  if (params.input.notifyMembers && deadline.getTime() > Date.now()) {
    await notifyGroup(params.group._id, {
      type: 'CONTRIBUTION_DUE_SOON',
      title: 'New contribution period',
      body: `${period.title}: ${formatMoney(period.defaultAmountMinor, params.group.currency)} due by ${formatDate(period.deadline)}.`,
      data: { periodId: String(period._id), groupId: String(params.group._id) },
      excludeUserId: params.actorId,
    });
  }

  return enrichPeriod(period.toObject(), params.group, true);
}

export async function updateContributionPeriod(params: {
  group: AnyDoc;
  actorId: string;
  periodId: string;
  input: { title?: string; deadline?: string; status?: 'OPEN' | 'CLOSED' };
  req: Request;
}): Promise<ContributionPeriodDTO> {
  const period = await ContributionPeriod.findOne({
    _id: params.periodId,
    groupId: params.group._id,
  });
  if (!period) throw Errors.notFound('Contribution period not found.');

  if (params.input.title !== undefined) period.title = params.input.title;
  if (params.input.deadline !== undefined) {
    const deadline = parseDate(params.input.deadline, 'deadline');
    if (deadline.getTime() < period.startsAt.getTime()) {
      throw Errors.validation('Deadline must be after the start date.', { field: 'deadline' });
    }
    period.deadline = deadline;
  }
  if (params.input.status !== undefined) {
    period.status = params.input.status;
    period.closedAt = params.input.status === 'CLOSED' ? period.closedAt ?? new Date() : null;
  }

  await period.save();
  await recordAudit({
    groupId: params.group._id,
    actorId: params.actorId,
    action: params.input.status === 'CLOSED' ? 'PERIOD_CLOSED' : 'PERIOD_CREATED',
    entityType: 'ContributionPeriod',
    entityId: String(period._id),
    metadata: {
      updated: true,
      title: period.title,
      deadline: period.deadline,
      status: period.status,
    },
    req: params.req,
  });

  return enrichPeriod(period.toObject(), params.group, true);
}

export async function closeContributionPeriod(params: {
  group: AnyDoc;
  actorId: string;
  periodId: string;
  req: Request;
}): Promise<ContributionPeriodDTO> {
  const period = await ContributionPeriod.findOne({
    _id: params.periodId,
    groupId: params.group._id,
  });
  if (!period) throw Errors.notFound('Contribution period not found.');
  if (period.status === 'CLOSED') throw Errors.conflict('This period is already closed.');
  period.status = 'CLOSED';
  period.closedAt = new Date();
  await period.save();
  await recordAudit({
    groupId: params.group._id,
    actorId: params.actorId,
    action: 'PERIOD_CLOSED',
    entityType: 'ContributionPeriod',
    entityId: String(period._id),
    req: params.req,
  });
  return enrichPeriod(period.toObject(), params.group, true);
}

export async function applyContributionInSession(params: {
  session: ClientSession;
  group: AnyDoc;
  memberUser: AnyDoc;
  period?: AnyDoc | null;
  amountMinor: number;
  paymentMethod: PaymentMethod;
  description?: string | null;
  occurredAt: Date;
  receiptUrl?: string | null;
  actorId: string;
  idempotencyKey?: string | null;
}) {
  const description =
    params.description?.trim() ||
    (params.period ? `${params.period.title} contribution` : 'Contribution');
  const [contribution] = await Contribution.create(
    [
      {
        groupId: params.group._id,
        memberId: params.memberUser._id,
        periodId: params.period?._id ?? null,
        periodTitle: params.period?.title ?? null,
        amountMinor: params.amountMinor,
        currency: params.group.currency,
        paymentMethod: params.paymentMethod,
        description,
        occurredAt: params.occurredAt,
        status: 'POSTED',
        receiptUrl: params.receiptUrl ?? null,
        recordedBy: new Types.ObjectId(params.actorId),
        idempotencyKey: params.idempotencyKey ?? null,
      },
    ],
    { session: params.session },
  );

  const transaction = await appendLedgerEntry({
    groupId: params.group._id,
    type: 'CONTRIBUTION',
    direction: 'IN',
    amountMinor: params.amountMinor,
    currency: params.group.currency,
    description,
    occurredAt: params.occurredAt,
    recordedById: params.actorId,
    memberId: params.memberUser._id,
    periodId: params.period?._id ?? null,
    receiptUrl: params.receiptUrl ?? null,
    paymentMethod: params.paymentMethod,
    contributionId: contribution._id,
    idempotencyKey: params.idempotencyKey ?? null,
    session: params.session,
  });

  contribution.transactionId = transaction._id;
  await contribution.save({ session: params.session });

  await recordAudit(
    {
      groupId: params.group._id,
      actorId: params.actorId,
      action: 'CONTRIBUTION_RECORDED',
      entityType: 'Contribution',
      entityId: String(contribution._id),
      metadata: {
        memberId: String(params.memberUser._id),
        amountMinor: params.amountMinor,
        transactionId: String(transaction._id),
        periodId: params.period?._id ? String(params.period._id) : null,
      },
    },
    params.session,
  );

  return { contribution, transaction };
}

async function serializeContributionById(id: string): Promise<AnyDoc | null> {
  const contribution = await Contribution.findById(id)
    .populate('memberId', 'name username avatarUrl')
    .populate('recordedBy', 'name username avatarUrl')
    .populate('transactionId', 'reference')
    .lean();
  if (!contribution) return null;
  return serializeContribution({
    ...contribution,
    reference: (contribution.transactionId as AnyDoc | null)?.reference ?? null,
  });
}

async function replayContribution(groupId: string, idempotencyKey: string) {
  const existing = await findIdempotentTransaction(groupId, idempotencyKey);
  if (!existing?.contributionId) return null;
  return serializeContributionById(String(existing.contributionId));
}

export async function recordContribution(params: {
  group: AnyDoc;
  actorId: string;
  input: RecordContributionInput;
  idempotencyKey: string;
  req: Request;
}) {
  const replay = await replayContribution(String(params.group._id), params.idempotencyKey);
  if (replay) return { contribution: replay, replayed: true };

  const membership = await GroupMembership.findOne({
    groupId: params.group._id,
    userId: params.input.memberId,
    status: 'ACTIVE',
  }).lean();
  if (!membership) throw Errors.validation('Select an active member of this hostel.', {
    field: 'memberId',
  });
  const memberUser = await User.findById(params.input.memberId).lean();
  if (!memberUser) throw Errors.notFound('Member not found.');

  let period: AnyDoc | null = null;
  if (params.input.periodId) {
    const periodDoc = await ContributionPeriod.findOne({
      _id: params.input.periodId,
      groupId: params.group._id,
    }).lean();
    if (!periodDoc) throw Errors.validation('Contribution period not found.', { field: 'periodId' });
    if (periodDoc.status === 'CLOSED') {
      throw Errors.conflict('This contribution period is closed.');
    }
    period = periodDoc;
  }

  const occurredAt = params.input.occurredAt
    ? parseDate(params.input.occurredAt, 'payment date')
    : new Date();
  assertNotFuture(occurredAt, 'Payment date');

  let contributionId = '';
  try {
    const result = await withTransaction(async (session) => {
      const raceReplay = await replayContribution(String(params.group._id), params.idempotencyKey);
      if (raceReplay) return { replayed: true, contribution: raceReplay };
      const applied = await applyContributionInSession({
        session,
        group: params.group,
        memberUser,
        period,
        amountMinor: params.input.amountMinor,
        paymentMethod: params.input.paymentMethod,
        description: params.input.description,
        occurredAt,
        receiptUrl: params.input.receiptUrl || null,
        actorId: params.actorId,
        idempotencyKey: params.idempotencyKey,
      });
      contributionId = String(applied.contribution._id);
      return { replayed: false, contribution: applied.contribution };
    });
    if (result.replayed) {
      return { contribution: result.contribution, replayed: true };
    }
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const existing = await replayContribution(String(params.group._id), params.idempotencyKey);
      if (existing) return { contribution: existing, replayed: true };
      throw Errors.duplicateRequest('This contribution was already recorded.');
    }
    throw error;
  }

  const serialized = await serializeContributionById(contributionId);
  if (!serialized) throw Errors.internal('Could not load the recorded contribution.');

  const config = params.group.settings?.notifications;
  if ((config?.onContribution ?? true) && String(memberUser._id) !== params.actorId) {
    await notifyUsers({
      userIds: [memberUser._id],
      groupId: params.group._id,
      type: 'CONTRIBUTION_RECORDED',
      title: 'Payment recorded',
      body: `${formatMoney(params.input.amountMinor, params.group.currency)} was added to your contribution for ${params.group.name}.`,
      data: {
        groupId: String(params.group._id),
        periodId: params.input.periodId ?? null,
      },
    });
  }

  return { contribution: serialized, replayed: false };
}

export async function listContributions(params: {
  groupId: string;
  query: {
    page?: number;
    limit?: number;
    memberId?: string;
    periodId?: string;
    status?: 'POSTED' | 'REVERSED';
    from?: string;
    to?: string;
  };
}) {
  const { page, limit, skip } = getPaging(params.query);
  const filter: Record<string, unknown> = { groupId: new Types.ObjectId(params.groupId) };
  if (params.query.memberId) filter.memberId = new Types.ObjectId(params.query.memberId);
  if (params.query.periodId) filter.periodId = new Types.ObjectId(params.query.periodId);
  if (params.query.status) filter.status = params.query.status;
  if (params.query.from || params.query.to) {
    filter.occurredAt = {
      ...(params.query.from ? { $gte: parseDate(params.query.from, 'from') } : {}),
      ...(params.query.to ? { $lte: parseDate(params.query.to, 'to') } : {}),
    };
  }

  const [total, rows] = await Promise.all([
    Contribution.countDocuments(filter),
    Contribution.find(filter)
      .sort({ occurredAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('memberId', 'name username avatarUrl')
      .populate('recordedBy', 'name username avatarUrl')
      .populate('transactionId', 'reference')
      .lean(),
  ]);

  return {
    items: rows.map((row) =>
      serializeContribution({
        ...row,
        reference: (row.transactionId as AnyDoc | null)?.reference ?? null,
      }),
    ),
    meta: buildMeta(page, limit, total),
  };
}

export async function getContributionDetail(groupId: string, contributionId: string) {
  const contribution = await Contribution.findOne({
    _id: contributionId,
    groupId: new Types.ObjectId(groupId),
  })
    .populate('memberId', 'name username avatarUrl')
    .populate('recordedBy', 'name username avatarUrl')
    .populate('transactionId', 'reference')
    .lean();
  if (!contribution) throw Errors.notFound('Contribution not found.');
  return serializeContribution({
    ...contribution,
    reference: (contribution.transactionId as AnyDoc | null)?.reference ?? null,
  });
}

export async function reverseContribution(params: {
  group: AnyDoc;
  actorId: string;
  actorRole: EffectiveRole;
  contributionId: string;
  reason: string;
  idempotencyKey: string;
  req: Request;
}) {
  const contribution = await Contribution.findOne({
    _id: params.contributionId,
    groupId: params.group._id,
  }).lean();
  if (!contribution) throw Errors.notFound('Contribution not found.');
  const transaction = await Transaction.findOne({
    _id: contribution.transactionId,
    groupId: params.group._id,
  }).lean();
  if (!transaction) throw Errors.internal('The ledger entry for this contribution is missing.');
  const replay = await findIdempotentTransaction(String(params.group._id), params.idempotencyKey);
  if (replay) {
    if (String(replay.reversalOf ?? '') !== String(transaction._id)) {
      throw Errors.conflict('This Idempotency-Key was already used for another financial operation.');
    }
    return { transaction: serializeTransaction(replay), replayed: true };
  }
  if (contribution.status === 'REVERSED') {
    throw Errors.conflict('This contribution has already been reversed.');
  }
  if (transaction.status === 'REVERSED') {
    throw Errors.conflict('This contribution has already been reversed.');
  }

  const isOwner = params.actorRole === 'OWNER';
  const isRecorder = String(contribution.recordedBy) === params.actorId;
  const withinWindow =
    Date.now() - new Date(contribution.createdAt).getTime() <= 24 * 60 * 60 * 1000;
  if (!isOwner && !(isRecorder && withinWindow)) {
    throw Errors.forbidden(
      'You can only reverse a contribution you recorded within the last 24 hours.',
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
    userIds: [contribution.memberId],
    groupId: params.group._id,
    type: 'GENERAL',
    title: 'Contribution reversed',
    body: `${formatMoney(contribution.amountMinor, params.group.currency)} contribution was reversed. Reason: ${params.reason}`,
    excludeUserId: params.actorId,
  });
  await notifyGroup(params.group._id, {
    type: 'GENERAL',
    title: 'Financial record reversed',
    body: 'A contribution was reversed by an administrator. The ledger shows the full audit trail.',
    excludeUserId: params.actorId,
  });

  void params.req;
  return { transaction: serializeTransaction(reversal), replayed: false };
}
