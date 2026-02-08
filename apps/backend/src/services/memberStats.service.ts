import { Types } from 'mongoose';
import type { PaymentStatus } from '@hostelmate/shared';
import { Contribution } from '../models/contribution.model';
import { ContributionPeriod } from '../models/contributionPeriod.model';
import { GroupMembership } from '../models/membership.model';
import { User } from '../models/user.model';
import type { MemberStatsDTO, PeriodMemberStatusDTO } from '@hostelmate/shared';

type AnyDoc = Record<string, any>;

export interface MemberWithStats {
  membership: AnyDoc;
  user: AnyDoc;
  stats: MemberStatsDTO;
}

export async function findActivePeriod(groupId: string | Types.ObjectId): Promise<AnyDoc | null> {
  return ContributionPeriod.findOne({
    groupId: new Types.ObjectId(String(groupId)),
    status: 'OPEN',
  })
    .sort({ startsAt: -1 })
    .lean();
}

export async function getPeriodPaidMap(
  groupId: string | Types.ObjectId,
  periodId: string | Types.ObjectId,
): Promise<Map<string, { paidMinor: number; count: number }>> {
  const rows = await Contribution.aggregate([
    {
      $match: {
        groupId: new Types.ObjectId(String(groupId)),
        periodId: new Types.ObjectId(String(periodId)),
        status: 'POSTED',
      },
    },
    {
      $group: {
        _id: '$memberId',
        paidMinor: { $sum: '$amountMinor' },
        count: { $sum: 1 },
      },
    },
  ]);
  return new Map(
    rows.map((row) => [String(row._id), { paidMinor: row.paidMinor ?? 0, count: row.count ?? 0 }]),
  );
}

export async function getLifetimePaidMap(
  groupId: string | Types.ObjectId,
  memberIds?: Array<string | Types.ObjectId>,
): Promise<Map<string, number>> {
  const match: Record<string, unknown> = {
    groupId: new Types.ObjectId(String(groupId)),
    status: 'POSTED',
  };
  if (memberIds?.length) {
    match.memberId = { $in: memberIds.map((id) => new Types.ObjectId(String(id))) };
  }
  const rows = await Contribution.aggregate([
    { $match: match },
    { $group: { _id: '$memberId', total: { $sum: '$amountMinor' } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.total ?? 0]));
}

export function expectedAmountFor(
  period: AnyDoc | null,
  membership: AnyDoc,
): number {
  if (!period) return 0;
  const overrides: AnyDoc[] = period.overrides ?? [];
  const override = overrides.find(
    (entry) => String(entry.memberId) === String(membership.userId),
  );
  if (override) return override.amountMinor ?? 0;
  return period.defaultAmountMinor ?? 0;
}

export function paymentStatusFor(
  expectedMinor: number,
  paidMinor: number,
  deadline?: Date | string | null,
  now = new Date(),
): PaymentStatus {
  if (expectedMinor <= 0) return 'PAID';
  if (paidMinor >= expectedMinor) return 'PAID';
  const overdue = deadline ? new Date(deadline).getTime() < now.getTime() : false;
  if (overdue) return 'OVERDUE';
  return paidMinor > 0 ? 'PARTIAL' : 'UNPAID';
}

export function buildMemberStats(params: {
  period: AnyDoc | null;
  membership: AnyDoc;
  paidMinor: number;
  contributionCount: number;
}): MemberStatsDTO {
  const expectedMinor = expectedAmountFor(params.period, params.membership);
  const paidMinor = params.paidMinor;
  const remainingMinor = Math.max(0, expectedMinor - paidMinor);
  return {
    expectedMinor,
    paidMinor,
    remainingMinor,
    status: paymentStatusFor(expectedMinor, paidMinor, params.period?.deadline),
    periodId: params.period ? String(params.period._id) : null,
    periodTitle: params.period?.title ?? null,
    deadline: params.period?.deadline ? new Date(params.period.deadline).toISOString() : null,
    contributionCount: params.contributionCount,
  };
}

export async function loadMembersWithStats(
  groupId: string | Types.ObjectId,
): Promise<{ members: MemberWithStats[]; period: AnyDoc | null }> {
  const groupObjectId = new Types.ObjectId(String(groupId));
  const memberships = await GroupMembership.find({ groupId: groupObjectId, status: 'ACTIVE' })
    .sort({ joinedAt: 1 })
    .lean();
  const userIds = memberships.map((membership) => membership.userId);
  const users = await User.find({ _id: { $in: userIds } })
    .select('name username email phone avatarUrl')
    .lean();
  const userMap = new Map(users.map((user) => [String(user._id), user as AnyDoc]));

  const period = await findActivePeriod(groupId);
  const paidMap = period ? await getPeriodPaidMap(groupId, period._id) : new Map();

  const members = memberships.map((membership) => {
    const user = userMap.get(String(membership.userId)) ?? {};
    const paidInfo = paidMap.get(String(membership.userId));
    const paid = paidInfo?.paidMinor ?? 0;
    const count = paidInfo?.count ?? 0;
    return {
      membership: membership as AnyDoc,
      user,
      stats: buildMemberStats({
        period,
        membership,
        paidMinor: paid,
        contributionCount: count,
      }),
    };
  });

  return { members, period };
}

export async function buildPeriodMemberStatuses(params: {
  period: AnyDoc;
  memberships: AnyDoc[];
  users: AnyDoc[];
}): Promise<PeriodMemberStatusDTO[]> {
  const paidMap = await getPeriodPaidMap(
    params.period.groupId,
    params.period._id,
  );
  const userMap = new Map(params.users.map((user) => [String(user._id), user]));
  return params.memberships.map((membership) => {
    const userId = String(membership.userId);
    const user = userMap.get(userId) ?? {};
    const expectedMinor = expectedAmountFor(params.period, membership);
    const paidInfo = paidMap.get(userId) ?? { paidMinor: 0, count: 0 };
    const remainingMinor = Math.max(0, expectedMinor - paidInfo.paidMinor);
    return {
      memberId: String(membership._id),
      userId,
      name: user.name ?? 'Member',
      avatarUrl: user.avatarUrl ?? null,
      expectedMinor,
      paidMinor: paidInfo.paidMinor,
      remainingMinor,
      status: paymentStatusFor(expectedMinor, paidInfo.paidMinor, params.period.deadline),
      contributionsCount: paidInfo.count,
    };
  });
}
