import { Types } from 'mongoose';
import type { DashboardDTO, MemberStatsDTO } from '@hostelmate/shared';
import { Transaction } from '../models/transaction.model';
import { PaymentRequest } from '../models/paymentRequest.model';
import { Wallet } from '../models/wallet.model';
import { Errors } from '../utils/errors';
import { startOfDayDate, startOfMonthDate } from '../utils/dates';
import {
  getFlowTotals,
  getOpeningBalance,
} from './analytics.service';
import { enrichPeriod } from './contribution.service';
import { loadMembersWithStats } from './memberStats.service';
import {
  serializeGroup,
  serializeMembership,
  serializeTransaction,
  serializeWallet,
} from './serializers';

type AnyDoc = Record<string, any>;

const EMPTY_STATS: MemberStatsDTO = {
  expectedMinor: 0,
  paidMinor: 0,
  remainingMinor: 0,
  status: 'UNPAID',
  contributionCount: 0,
};

export async function getDashboard(params: {
  group: AnyDoc;
  membership: AnyDoc;
  userId: string;
}): Promise<DashboardDTO> {
  const groupId = String(params.group._id);
  const now = new Date();
  const monthStart = startOfMonthDate(now);
  const dayStart = startOfDayDate(now);

  const [walletRaw, membersResult, pendingRequests, monthTotals, todayTotals, openingMonth, recent] =
    await Promise.all([
      Wallet.findOne({ groupId: params.group._id }).lean(),
      loadMembersWithStats(groupId),
      PaymentRequest.countDocuments({
        groupId: new Types.ObjectId(groupId),
        status: 'PENDING',
      }),
      getFlowTotals(groupId, monthStart, now),
      getFlowTotals(groupId, dayStart, now),
      getOpeningBalance(groupId, monthStart),
      Transaction.find({ groupId: params.group._id })
        .sort({ occurredAt: -1, sequence: -1 })
        .limit(7)
        .populate('memberId', 'name username avatarUrl')
        .populate('recordedById', 'name username avatarUrl')
        .lean(),
    ]);

  if (!walletRaw) throw Errors.internal('Group wallet is missing.');

  const pendingContributionsMinor = membersResult.members.reduce(
    (total, member) => total + member.stats.remainingMinor,
    0,
  );
  const wallet = serializeWallet(walletRaw, pendingContributionsMinor);

  const myEntry = membersResult.members.find(
    (member) => String(member.membership.userId) === params.userId,
  );
  const myStats = myEntry?.stats ?? EMPTY_STATS;

  const activePeriod = membersResult.period
    ? await enrichPeriod(membersResult.period, params.group, true, {
        memberships: membersResult.members.map((member) => member.membership),
        users: membersResult.members.map((member) => member.user),
      })
    : null;

  const statusCount = (status: string) =>
    membersResult.members.filter((member) => member.stats.status === status).length;

  return {
    group: serializeGroup(params.group),
    membership: serializeMembership(params.membership, params.group),
    wallet,
    myStats,
    activePeriod,
    month: {
      openingBalanceMinor: openingMonth,
      closingBalanceMinor: openingMonth + monthTotals.netMinor,
      contributionsMinor: monthTotals.contributionsMinor,
      expensesMinor: monthTotals.expensesMinor,
      transactionCount: monthTotals.transactionCount,
    },
    today: {
      contributionsMinor: todayTotals.contributionsMinor,
      expensesMinor: todayTotals.expensesMinor,
      purchaseCount: await Transaction.countDocuments({
        groupId: params.group._id,
        type: 'EXPENSE',
        occurredAt: { $gte: dayStart, $lte: now },
      }),
      contributionCount: await Transaction.countDocuments({
        groupId: params.group._id,
        type: 'CONTRIBUTION',
        occurredAt: { $gte: dayStart, $lte: now },
      }),
    },
    recentTransactions: recent.map(serializeTransaction),
    memberCount: membersResult.members.length,
    membersSummary: {
      paid: statusCount('PAID'),
      partial: statusCount('PARTIAL'),
      unpaid: statusCount('UNPAID'),
      overdue: statusCount('OVERDUE'),
    },
    pendingPaymentRequests: pendingRequests,
  };
}
