import { Types } from 'mongoose';
import type { Request } from 'express';
import {
  CURRENCIES,
  GROUP_SETTINGS_DEFAULTS,
  type CreateGroupInput,
  type GroupSummaryDTO,
  type MemberDetailDTO,
  type UpdateGroupInput,
} from '@hostelmate/shared';
import { Group } from '../models/group.model';
import { GroupMembership } from '../models/membership.model';
import { Wallet } from '../models/wallet.model';
import { ContributionPeriod } from '../models/contributionPeriod.model';
import { Contribution } from '../models/contribution.model';
import { PaymentRequest } from '../models/paymentRequest.model';
import { AuditLog } from '../models/auditLog.model';
import { User } from '../models/user.model';
import { AdminTransfer } from '../models/adminTransfer.model';
import { withTransaction } from '../utils/transaction';
import { recordAudit } from './audit.service';
import { seedDefaultCategories } from './category.service';
import { Errors } from '../utils/errors';
import { buildMeta, getPaging } from '../utils/api';
import {
  serializeAuditLog,
  serializeContribution,
  serializeGroup,
  serializeGroupSummary,
  serializeMember,
  serializeMembership,
  serializePeriodMemberStatus,
} from './serializers';
import {
  expectedAmountFor,
  getLifetimePaidMap,
  loadMembersWithStats,
  paymentStatusFor,
} from './memberStats.service';
import { notifyGroup, notifyUsers } from './notification.service';
import {
  localEndOfMonth,
  localStartOfMonth,
  monthLabel,
  periodDeadlineDate,
} from '../utils/dates';

type AnyDoc = Record<string, any>;

export async function createGroup(params: {
  userId: string;
  input: CreateGroupInput;
  req: Request;
}): Promise<{ group: ReturnType<typeof serializeGroup>; membership: ReturnType<typeof serializeMembership> }> {
  const userId = new Types.ObjectId(params.userId);
  const currency = CURRENCIES.find((entry) => entry.code === params.input.currency) ?? CURRENCIES[0];
  const monthlyContributionMinor =
    params.input.monthlyContributionMinor ?? GROUP_SETTINGS_DEFAULTS.monthlyContributionMinor;
  const contributionDeadlineDay =
    params.input.contributionDeadlineDay ?? GROUP_SETTINGS_DEFAULTS.contributionDeadlineDay;

  const created = await withTransaction(async (session) => {
    const [group] = await Group.create(
      [
        {
          name: params.input.name,
          description: params.input.description || null,
          currency: currency.code,
          currencyMinorUnit: currency.minorUnit,
          ownerId: userId,
          originalOwnerId: userId,
          status: 'ACTIVE',
          createdBy: userId,
          settings: {
            monthlyContributionMinor,
            weeklyContributionMinor: GROUP_SETTINGS_DEFAULTS.weeklyContributionMinor,
            contributionDeadlineDay,
            weekStartsOn: GROUP_SETTINGS_DEFAULTS.weekStartsOn,
            memberReportExport: GROUP_SETTINGS_DEFAULTS.memberReportExport,
            adminReportExport: GROUP_SETTINGS_DEFAULTS.adminReportExport,
            receiptRequiredAboveMinor: GROUP_SETTINGS_DEFAULTS.receiptRequiredAboveMinor,
            notifications: { ...GROUP_SETTINGS_DEFAULTS.notifications },
          },
        },
      ],
      { session },
    );

    const [membership] = await GroupMembership.create(
      [
        {
          groupId: group._id,
          userId,
          role: 'OWNER',
          isOriginalOwner: true,
          status: 'ACTIVE',
          joinedAt: new Date(),
        },
      ],
      { session },
    );

    await Wallet.create(
      [
        {
          groupId: group._id,
          currency: currency.code,
          openingBalanceMinor: 0,
        },
      ],
      { session },
    );

    await seedDefaultCategories(group._id, userId, session);

    await recordAudit(
      {
        groupId: group._id,
        actorId: userId,
        action: 'GROUP_CREATED',
        entityType: 'Group',
        entityId: String(group._id),
        metadata: { name: group.name, currency: currency.code },
        req: params.req,
      },
      session,
    );

    if (monthlyContributionMinor > 0) {
      const now = new Date();
      const startsAt = localStartOfMonth(now);
      const regularDeadline = periodDeadlineDate(now, contributionDeadlineDay);
      const deadline =
        regularDeadline.getTime() < now.getTime() ? localEndOfMonth(now).toDate() : regularDeadline;
      const [period] = await ContributionPeriod.create(
        [
          {
            groupId: group._id,
            title: `${monthLabel(now)} Contribution`,
            periodType: 'MONTHLY',
            defaultAmountMinor: monthlyContributionMinor,
            currency: currency.code,
            startsAt: startsAt.toDate(),
            deadline,
            status: 'OPEN',
            createdBy: userId,
          },
        ],
        { session },
      );
      await recordAudit(
        {
          groupId: group._id,
          actorId: userId,
          action: 'PERIOD_CREATED',
          entityType: 'ContributionPeriod',
          entityId: String(period._id),
          metadata: { title: period.title, amountMinor: period.defaultAmountMinor },
          req: params.req,
        },
        session,
      );
    }

    return { group, membership };
  });

  return {
    group: serializeGroup(created.group),
    membership: serializeMembership(created.membership, created.group),
  };
}

export async function listMyGroups(userId: string): Promise<GroupSummaryDTO[]> {
  const userObjectId = new Types.ObjectId(userId);
  const memberships = await GroupMembership.find({ userId: userObjectId, status: 'ACTIVE' })
    .sort({ createdAt: 1 })
    .lean();
  if (!memberships.length) return [];

  const groupIds = memberships.map((membership) => membership.groupId);
  const groups = await Group.find({ _id: { $in: groupIds } }).lean();
  const groupMap = new Map(groups.map((group) => [String(group._id), group]));

  const counts = await GroupMembership.aggregate([
    { $match: { groupId: { $in: groupIds }, status: 'ACTIVE' } },
    { $group: { _id: '$groupId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((row) => [String(row._id), row.count as number]));

  return memberships
    .map((membership) => {
      const group = groupMap.get(String(membership.groupId));
      if (!group) return null;
      return serializeGroupSummary(group, membership, countMap.get(String(group._id)) ?? 0);
    })
    .filter(Boolean) as GroupSummaryDTO[];
}

export async function updateGroup(params: {
  group: AnyDoc;
  actorId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
  input: UpdateGroupInput;
  req: Request;
}): Promise<ReturnType<typeof serializeGroup>> {
  const { group, input } = params;
  const update: Record<string, unknown> = {};
  const before = {
    name: group.name,
    description: group.description,
    avatarUrl: group.avatarUrl,
    currency: group.currency,
    settings: group.settings,
  };

  if (input.name !== undefined) update.name = input.name;
  if (input.description !== undefined) update.description = input.description || null;
  if (input.avatarUrl !== undefined) update.avatarUrl = input.avatarUrl || null;

  let currencyChanged = false;
  if (input.currency && input.currency !== group.currency) {
    if (params.role !== 'OWNER') {
      throw Errors.forbidden('Only the hostel owner can change the currency.');
    }
    if (!CURRENCIES.some((entry) => entry.code === input.currency)) {
      throw Errors.validation('Unsupported currency.');
    }
    const wallet = await Wallet.findOne({ groupId: group._id }).lean();
    if ((wallet?.transactionCount ?? 0) > 0) {
      throw Errors.conflict(
        'Currency cannot be changed after the first wallet transaction. Keep the existing currency.',
      );
    }
    update.currency = input.currency;
    update.currencyMinorUnit =
      CURRENCIES.find((entry) => entry.code === input.currency)?.minorUnit ?? 2;
    currencyChanged = true;
  }

  if (input.settings) {
    const settings = group.settings?.toObject?.() ?? group.settings ?? {};
    const merged = { ...settings };
    const nextSettings = input.settings;
    const directKeys = [
      'monthlyContributionMinor',
      'weeklyContributionMinor',
      'contributionDeadlineDay',
      'weekStartsOn',
      'memberReportExport',
      'adminReportExport',
      'receiptRequiredAboveMinor',
    ] as const;
    for (const key of directKeys) {
      if (nextSettings[key] !== undefined) merged[key] = nextSettings[key];
    }
    if (nextSettings.notifications) {
      merged.notifications = {
        ...(settings.notifications ?? GROUP_SETTINGS_DEFAULTS.notifications),
        ...nextSettings.notifications,
      };
    }
    update.settings = merged;
  }

  if (!Object.keys(update).length) {
    return serializeGroup(group);
  }

  await withTransaction(async (session) => {
    await Group.updateOne({ _id: group._id }, { $set: update }, { session });
    if (currencyChanged) {
      await Wallet.updateOne(
        { groupId: group._id },
        { $set: { currency: update.currency } },
        { session },
      );
    }
    await recordAudit(
      {
        groupId: group._id,
        actorId: params.actorId,
        action: input.settings ? 'SETTINGS_UPDATED' : 'GROUP_UPDATED',
        entityType: 'Group',
        entityId: String(group._id),
        metadata: {
          before,
          after: { ...before, ...update },
        },
        req: params.req,
      },
      session,
    );
  });

  const updated = await Group.findById(group._id).lean();
  return serializeGroup(updated as AnyDoc);
}

export async function listMembers(groupId: string) {
  const { members } = await loadMembersWithStats(groupId);
  return members.map(({ membership, user, stats }) => serializeMember(membership, user, stats));
}

export async function getMemberDetail(params: {
  groupId: string;
  userId: string;
}): Promise<MemberDetailDTO> {
  const groupObjectId = new Types.ObjectId(params.groupId);
  const memberObjectId = new Types.ObjectId(params.userId);
  const membership = await GroupMembership.findOne({
    groupId: groupObjectId,
    userId: memberObjectId,
    status: 'ACTIVE',
  }).lean();
  if (!membership) throw Errors.notFound('Member not found in this hostel.');

  const user = await User.findById(memberObjectId)
    .select('name username email phone avatarUrl')
    .lean();
  if (!user) throw Errors.notFound('Member not found.');

  const { members } = await loadMembersWithStats(params.groupId);
  const entry = members.find((member) => String(member.membership.userId) === params.userId);
  const stats = entry?.stats ?? {
    expectedMinor: 0,
    paidMinor: 0,
    remainingMinor: 0,
    status: 'UNPAID' as const,
    contributionCount: 0,
  };

  const [lifetimeMap, recentContributionsRaw, periods] = await Promise.all([
    getLifetimePaidMap(params.groupId, [memberObjectId]),
    Contribution.find({ groupId: groupObjectId, memberId: memberObjectId })
      .sort({ occurredAt: -1 })
      .limit(8)
      .populate('recordedBy', 'name username avatarUrl')
      .lean(),
    ContributionPeriod.find({ groupId: groupObjectId }).sort({ startsAt: -1 }).limit(6).lean(),
  ]);

  const memberContributions = await Contribution.find({
    groupId: groupObjectId,
    memberId: memberObjectId,
    status: 'POSTED',
    periodId: { $in: periods.map((period) => period._id) },
  }).lean();

  const periodStatuses = periods.map((period) => {
    const paid = memberContributions
      .filter((contribution) => String(contribution.periodId) === String(period._id))
      .reduce((total, contribution) => total + contribution.amountMinor, 0);
    const expectedMinor = expectedAmountFor(period, membership);
    const count = memberContributions.filter(
      (contribution) => String(contribution.periodId) === String(period._id),
    ).length;
    return serializePeriodMemberStatus({
      memberId: membership._id,
      userId: membership.userId,
      name: user.name,
      avatarUrl: user.avatarUrl,
      expectedMinor,
      paidMinor: paid,
      remainingMinor: Math.max(0, expectedMinor - paid),
      status: paymentStatusFor(expectedMinor, paid, period.deadline),
      contributionsCount: count,
      periodId: String(period._id),
      periodTitle: period.title,
      startsAt: period.startsAt,
      deadline: period.deadline,
    });
  });

  return {
    ...serializeMember(membership, user, stats),
    totalContributedMinor: lifetimeMap.get(params.userId) ?? 0,
    recentContributions: recentContributionsRaw.map((contribution) =>
      serializeContribution({
        ...contribution,
        memberId: user,
      }),
    ),
    periods: periodStatuses,
  };
}

export async function updateMember(params: {
  group: AnyDoc;
  actorId: string;
  actorRole: 'OWNER' | 'ADMIN' | 'MEMBER';
  targetUserId: string;
  input: {
    nickname?: string;
    contributionOverrideMinor?: number | null;
    status?: 'ACTIVE' | 'SUSPENDED';
  };
  req: Request;
}) {
  const membership = await GroupMembership.findOne({
    groupId: params.group._id,
    userId: params.targetUserId,
    status: { $in: ['ACTIVE', 'SUSPENDED'] },
  });
  if (!membership) throw Errors.notFound('Member not found in this hostel.');
  if (String(membership.userId) === String(params.group.ownerId)) {
    throw Errors.forbidden('The hostel owner cannot be modified here.');
  }
  if (params.input.status !== undefined) {
    if (params.actorRole !== 'OWNER') {
      throw Errors.forbidden('Only the hostel owner can suspend or reactivate members.');
    }
    if (membership.role === 'ADMIN') {
      throw Errors.conflict('Remove this member’s admin rights before suspending them.');
    }
  }

  const before = {
    nickname: membership.nickname,
    contributionOverrideMinor: membership.contributionOverrideMinor,
    status: membership.status,
  };
  if (params.input.nickname !== undefined) {
    membership.nickname = params.input.nickname.trim() || null;
  }
  if (params.input.contributionOverrideMinor !== undefined) {
    membership.contributionOverrideMinor = params.input.contributionOverrideMinor;
  }
  if (params.input.status !== undefined) {
    membership.status = params.input.status;
    if (params.input.status === 'SUSPENDED') membership.leftAt = new Date();
  }
  await membership.save();

  await recordAudit({
    groupId: params.group._id,
    actorId: params.actorId,
    action: 'MEMBER_UPDATED',
    entityType: 'GroupMembership',
    entityId: String(membership._id),
    metadata: {
      before,
      after: {
        nickname: membership.nickname,
        contributionOverrideMinor: membership.contributionOverrideMinor,
        status: membership.status,
      },
    },
    req: params.req,
  });

  if (params.input.status === 'SUSPENDED') {
    await notifyUsers({
      userIds: [membership.userId],
      groupId: params.group._id,
      type: 'MEMBER_REMOVED',
      title: 'Membership paused',
      body: `Your membership in ${params.group.name} has been paused by the owner.`,
    });
  }

  const members = await listMembers(String(params.group._id));
  const member = members.find((entry) => entry.userId === String(membership.userId));
  if (!member) throw Errors.notFound('Member not found.');
  return member;
}

export async function removeMember(params: {
  group: AnyDoc;
  actorId: string;
  targetUserId: string;
  req: Request;
}): Promise<void> {
  if (String(params.targetUserId) === String(params.group.ownerId)) {
    throw Errors.forbidden('The hostel owner cannot be removed.');
  }
  const membership = await GroupMembership.findOne({
    groupId: params.group._id,
    userId: params.targetUserId,
    status: 'ACTIVE',
  });
  if (!membership) throw Errors.notFound('Member not found in this hostel.');
  if (membership.role === 'OWNER') {
    throw Errors.forbidden('The hostel owner cannot be removed.');
  }

  const wasAdmin = membership.role === 'ADMIN';
  const appointmentType = membership.tempAdminUntil ? 'TEMPORARY' : 'PERMANENT';

  await withTransaction(async (session) => {
    membership.status = 'LEFT';
    membership.role = 'MEMBER';
    membership.tempAdminUntil = null;
    membership.leftAt = new Date();
    await membership.save({ session });

    await PaymentRequest.updateMany(
      { groupId: params.group._id, memberId: membership.userId, status: 'PENDING' },
      { $set: { status: 'CANCELLED', reviewedAt: new Date(), rejectionReason: 'Member removed' } },
      { session },
    );

    if (wasAdmin) {
      await AdminTransfer.create(
        [
          {
            groupId: params.group._id,
            type: 'REVOCATION',
            appointmentType,
            fromUserId: params.actorId,
            toUserId: membership.userId,
            performedBy: params.actorId,
            effectiveFrom: new Date(),
            reason: 'Member removed from hostel',
          },
        ],
        { session },
      );
    }

    await recordAudit(
      {
        groupId: params.group._id,
        actorId: params.actorId,
        action: 'MEMBER_REMOVED',
        entityType: 'GroupMembership',
        entityId: String(membership._id),
        metadata: { userId: String(membership.userId) },
        req: params.req,
      },
      session,
    );
  });

  await notifyUsers({
    userIds: [membership.userId],
    groupId: params.group._id,
    type: 'MEMBER_REMOVED',
    title: 'Removed from hostel',
    body: `You are no longer a member of ${params.group.name}.`,
  });
  await notifyGroup(params.group._id, {
    type: 'MEMBER_REMOVED',
    title: 'Member removed',
    body: 'A member was removed from the hostel.',
    excludeUserId: params.actorId,
  });
}

export async function listAuditLogs(params: {
  groupId: string;
  page?: number;
  limit?: number;
}) {
  const { page, limit, skip } = getPaging(params);
  const groupId = new Types.ObjectId(params.groupId);
  const [total, rows] = await Promise.all([
    AuditLog.countDocuments({ groupId }),
    AuditLog.find({ groupId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actorId', 'name username avatarUrl')
      .lean(),
  ]);
  return {
    items: rows.map(serializeAuditLog),
    meta: buildMeta(page, limit, total),
  };
}
