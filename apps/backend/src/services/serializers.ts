import { Types } from 'mongoose';
import {
  GROUP_SETTINGS_DEFAULTS,
  resolveEffectiveRole,
  type AdminTransferDTO,
  type AuditLogDTO,
  type BasicUser,
  type CategoryBreakdownDTO,
  type ContributionDTO,
  type ContributionPeriodDTO,
  type EffectiveRole,
  type ExpenseCategoryDTO,
  type ExpenseDTO,
  type GroupDTO,
  type GroupSummaryDTO,
  type InvitationDTO,
  type MemberDTO,
  type MemberStatsDTO,
  type MembershipDTO,
  type NotificationDTO,
  type PaymentRequestDTO,
  type PeriodMemberStatusDTO,
  type SessionDTO,
  type TransactionDTO,
  type UserDTO,
  type WalletDTO,
} from '@hostelmate/shared';
import { env } from '../config/env';

type AnyDoc = Record<string, any>;

export function idOf(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Types.ObjectId) return value.toString();
  if (typeof value === 'object') {
    const doc = value as AnyDoc;
    if (doc._id) return String(doc._id);
    if (doc.id) return String(doc.id);
  }
  return String(value);
}

export function iso(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function isoOr(value: unknown, fallback: string): string {
  return iso(value) ?? fallback;
}

export function serializeBasicUser(value: unknown): BasicUser | null {
  if (!value || typeof value !== 'object') return null;
  const doc = value as AnyDoc;
  if (!doc.name && !doc._id) return null;
  return {
    id: idOf(doc) ?? '',
    name: doc.name ?? 'Unknown member',
    ...(doc.username ? { username: doc.username } : {}),
    avatarUrl: doc.avatarUrl ?? null,
  };
}

export function serializeUser(user: AnyDoc): UserDTO {
  return {
    id: String(user._id),
    name: user.name,
    username: user.username,
    email: user.email,
    phone: user.phone ?? null,
    avatarUrl: user.avatarUrl ?? null,
    createdAt: isoOr(user.createdAt, new Date().toISOString()),
  };
}

export function serializeGroup(group: AnyDoc): GroupDTO {
  const settings = group.settings ?? {};
  return {
    id: String(group._id),
    name: group.name,
    description: group.description ?? null,
    avatarUrl: group.avatarUrl ?? null,
    currency: group.currency ?? 'PKR',
    ownerId: idOf(group.ownerId) ?? '',
    status: group.status ?? 'ACTIVE',
    settings: {
      monthlyContributionMinor:
        settings.monthlyContributionMinor ??
        GROUP_SETTINGS_DEFAULTS.monthlyContributionMinor,
      weeklyContributionMinor:
        settings.weeklyContributionMinor ?? GROUP_SETTINGS_DEFAULTS.weeklyContributionMinor,
      contributionDeadlineDay:
        settings.contributionDeadlineDay ?? GROUP_SETTINGS_DEFAULTS.contributionDeadlineDay,
      weekStartsOn: settings.weekStartsOn ?? GROUP_SETTINGS_DEFAULTS.weekStartsOn,
      memberReportExport:
        settings.memberReportExport ?? GROUP_SETTINGS_DEFAULTS.memberReportExport,
      adminReportExport: settings.adminReportExport ?? GROUP_SETTINGS_DEFAULTS.adminReportExport,
      receiptRequiredAboveMinor:
        settings.receiptRequiredAboveMinor ?? GROUP_SETTINGS_DEFAULTS.receiptRequiredAboveMinor,
      notifications: {
        onExpense:
          settings.notifications?.onExpense ??
          GROUP_SETTINGS_DEFAULTS.notifications.onExpense,
        onContribution:
          settings.notifications?.onContribution ??
          GROUP_SETTINGS_DEFAULTS.notifications.onContribution,
        deadlineReminders:
          settings.notifications?.deadlineReminders ??
          GROUP_SETTINGS_DEFAULTS.notifications.deadlineReminders,
        onAdminChange:
          settings.notifications?.onAdminChange ??
          GROUP_SETTINGS_DEFAULTS.notifications.onAdminChange,
        onMemberJoin:
          settings.notifications?.onMemberJoin ??
          GROUP_SETTINGS_DEFAULTS.notifications.onMemberJoin,
      },
    },
    createdAt: isoOr(group.createdAt, new Date().toISOString()),
  };
}

export function serializeMembership(
  membership: AnyDoc,
  group?: AnyDoc | null,
  overrideRole?: EffectiveRole,
): MembershipDTO {
  const ownerId = group?.ownerId ? idOf(group.ownerId) : null;
  const userId = idOf(membership.userId);
  const isOwner = Boolean(ownerId && userId === ownerId);
  const effectiveRole =
    overrideRole ??
    resolveEffectiveRole({
      role: membership.role,
      tempAdminUntil: membership.tempAdminUntil,
    });
  return {
    id: String(membership._id),
    groupId: idOf(membership.groupId) ?? '',
    userId: userId ?? '',
    role: membership.role,
    effectiveRole: ownerId && userId === ownerId ? 'OWNER' : effectiveRole,
    tempAdminUntil: iso(membership.tempAdminUntil),
    isOriginalOwner: Boolean(membership.isOriginalOwner),
    status: membership.status,
    joinedAt: isoOr(membership.joinedAt, isoOr(membership.createdAt, new Date().toISOString())),
    nickname: membership.nickname ?? null,
    contributionOverrideMinor: membership.contributionOverrideMinor ?? null,
  };
}

export function serializeGroupSummary(
  group: AnyDoc,
  membership: AnyDoc,
  memberCount: number,
): GroupSummaryDTO {
  return {
    group: serializeGroup(group),
    membership: serializeMembership(membership, group),
    memberCount,
  };
}

export function serializeWallet(wallet: AnyDoc, pendingContributionsMinor = 0): WalletDTO {
  return {
    groupId: idOf(wallet.groupId) ?? '',
    currency: wallet.currency ?? 'PKR',
    openingBalanceMinor: wallet.openingBalanceMinor ?? 0,
    contributionsMinor: wallet.contributionsMinor ?? 0,
    expensesMinor: wallet.expensesMinor ?? 0,
    adjustmentsMinor: wallet.adjustmentsMinor ?? 0,
    balanceMinor: wallet.balanceMinor ?? 0,
    pendingContributionsMinor,
    transactionCount: wallet.transactionCount ?? 0,
    lastSequence: wallet.lastSequence ?? 0,
    updatedAt: isoOr(wallet.updatedAt, new Date().toISOString()),
  };
}

export function serializeTransaction(transaction: AnyDoc): TransactionDTO {
  return {
    id: String(transaction._id),
    reference: transaction.reference,
    groupId: idOf(transaction.groupId) ?? '',
    sequence: transaction.sequence,
    type: transaction.type,
    direction: transaction.direction,
    amountMinor: transaction.amountMinor,
    currency: transaction.currency ?? 'PKR',
    balanceAfterMinor: transaction.balanceAfterMinor,
    status: transaction.status,
    description: transaction.description,
    occurredAt: isoOr(transaction.occurredAt, new Date().toISOString()),
    createdAt: isoOr(transaction.createdAt, new Date().toISOString()),
    member: serializeBasicUser(transaction.memberId),
    recordedBy: serializeBasicUser(transaction.recordedById) ?? {
      id: idOf(transaction.recordedById) ?? '',
      name: 'HostelMate',
    },
    category:
      transaction.categoryName || transaction.categoryId
        ? {
            id: idOf(transaction.categoryId),
            name: transaction.categoryName ?? 'Expense',
            icon: transaction.categoryIcon ?? null,
            color: transaction.categoryColor ?? null,
          }
        : null,
    receiptUrl: transaction.receiptUrl ?? null,
    paymentMethod: transaction.paymentMethod ?? null,
    contributionId: idOf(transaction.contributionId),
    expenseId: idOf(transaction.expenseId),
    reversalOf: idOf(transaction.reversalOf),
    relatedTransactionId: idOf(transaction.relatedTransactionId),
    adjusts: transaction.adjusts ?? null,
    reversalReason: transaction.reversalReason ?? null,
    periodId: idOf(transaction.periodId),
  };
}

export function serializeContribution(contribution: AnyDoc): ContributionDTO {
  return {
    id: String(contribution._id),
    groupId: idOf(contribution.groupId) ?? '',
    memberId: idOf(contribution.memberId) ?? '',
    member: serializeBasicUser(contribution.memberId),
    periodId: idOf(contribution.periodId),
    periodTitle: contribution.periodTitle ?? null,
    amountMinor: contribution.amountMinor,
    currency: contribution.currency ?? 'PKR',
    paymentMethod: contribution.paymentMethod,
    description: contribution.description ?? null,
    occurredAt: isoOr(contribution.occurredAt, new Date().toISOString()),
    status: contribution.status,
    receiptUrl: contribution.receiptUrl ?? null,
    transactionId: idOf(contribution.transactionId),
    reference:
      contribution.reference ??
      (contribution.transactionId as AnyDoc | null)?.reference ??
      null,
    recordedBy: serializeBasicUser(contribution.recordedBy),
    createdAt: isoOr(contribution.createdAt, new Date().toISOString()),
  };
}

export function serializeExpense(expense: AnyDoc): ExpenseDTO {
  return {
    id: String(expense._id),
    groupId: idOf(expense.groupId) ?? '',
    amountMinor: expense.amountMinor,
    currency: expense.currency ?? 'PKR',
    category: {
      id: idOf(expense.categoryId) ?? '',
      name: expense.categoryName ?? 'Expense',
      icon: expense.categoryIcon ?? null,
      color: expense.categoryColor ?? null,
    },
    description: expense.description,
    purchasedAt: isoOr(expense.purchasedAt, new Date().toISOString()),
    purchasedBy: serializeBasicUser(expense.purchasedById) ?? {
      id: idOf(expense.purchasedById) ?? '',
      name: 'Member',
    },
    recordedBy: serializeBasicUser(expense.recordedBy) ?? {
      id: idOf(expense.recordedBy) ?? '',
      name: 'HostelMate',
    },
    receiptUrl: expense.receiptUrl ?? null,
    paymentMethod: expense.paymentMethod ?? null,
    status: expense.status,
    transactionId: idOf(expense.transactionId),
    reference:
      expense.reference ??
      (expense.transactionId as AnyDoc | null)?.reference ??
      null,
    createdAt: isoOr(expense.createdAt, new Date().toISOString()),
  };
}

export function serializeCategory(
  category: AnyDoc,
  usageCount?: number,
): ExpenseCategoryDTO {
  return {
    id: String(category._id),
    groupId: idOf(category.groupId) ?? '',
    name: category.name,
    slug: category.slug,
    icon: category.icon ?? 'shopping-bag',
    color: category.color ?? '#6C4EF6',
    isDefault: Boolean(category.isDefault),
    isActive: Boolean(category.isActive),
    ...(usageCount !== undefined ? { usageCount } : {}),
  };
}

export function serializePeriod(period: AnyDoc): ContributionPeriodDTO {
  return {
    id: String(period._id),
    groupId: idOf(period.groupId) ?? '',
    title: period.title,
    periodType: period.periodType ?? 'MONTHLY',
    defaultAmountMinor: period.defaultAmountMinor,
    currency: period.currency ?? 'PKR',
    startsAt: isoOr(period.startsAt, new Date().toISOString()),
    deadline: isoOr(period.deadline, new Date().toISOString()),
    status: period.status,
    overrides: (period.overrides ?? []).map((override: AnyDoc) => ({
      memberId: idOf(override.memberId) ?? '',
      amountMinor: override.amountMinor,
    })),
    createdBy: serializeBasicUser(period.createdBy),
    createdAt: isoOr(period.createdAt, new Date().toISOString()),
  };
}

export function serializePeriodMemberStatus(member: AnyDoc): PeriodMemberStatusDTO {
  return {
    memberId: idOf(member.memberId) ?? '',
    userId: idOf(member.userId) ?? '',
    name: member.name ?? 'Member',
    avatarUrl: member.avatarUrl ?? null,
    expectedMinor: member.expectedMinor ?? 0,
    paidMinor: member.paidMinor ?? 0,
    remainingMinor: member.remainingMinor ?? 0,
    status: member.status,
    contributionsCount: member.contributionsCount ?? 0,
    periodId: idOf(member.periodId),
    periodTitle: member.periodTitle ?? null,
    startsAt: iso(member.startsAt),
    deadline: iso(member.deadline),
  };
}

export function serializePaymentRequest(request: AnyDoc): PaymentRequestDTO {
  return {
    id: String(request._id),
    groupId: idOf(request.groupId) ?? '',
    memberId: idOf(request.memberId) ?? '',
    member: serializeBasicUser(request.memberId),
    periodId: idOf(request.periodId),
    periodTitle: request.periodTitle ?? null,
    amountMinor: request.amountMinor,
    currency: request.currency ?? 'PKR',
    paymentMethod: request.paymentMethod,
    note: request.note ?? null,
    proofUrl: request.proofUrl ?? null,
    status: request.status,
    reviewedBy: serializeBasicUser(request.reviewedBy),
    reviewedAt: iso(request.reviewedAt),
    rejectionReason: request.rejectionReason ?? null,
    contributionId: idOf(request.contributionId),
    createdAt: isoOr(request.createdAt, new Date().toISOString()),
  };
}

export function buildInviteLink(code: string): string {
  const separator = env.APP_LINK_BASE.includes('?') ? '&' : '?';
  return `${env.APP_LINK_BASE}${separator}code=${encodeURIComponent(code)}`;
}

export function serializeInvitation(invitation: AnyDoc): InvitationDTO {
  return {
    id: String(invitation._id),
    groupId: idOf(invitation.groupId) ?? '',
    code: invitation.code,
    role: invitation.role,
    status: invitation.status,
    expiresAt: isoOr(invitation.expiresAt, new Date().toISOString()),
    maxUses: invitation.maxUses,
    uses: invitation.uses,
    createdAt: isoOr(invitation.createdAt, new Date().toISOString()),
    createdBy: serializeBasicUser(invitation.createdBy),
    acceptedBy: (invitation.acceptedBy ?? []).map((entry: AnyDoc) => ({
      userId: idOf(entry.userId) ?? '',
      name: entry.name ?? (typeof entry.userId === 'object' ? entry.userId?.name : '') ?? '',
      at: isoOr(entry.at, new Date().toISOString()),
    })),
    shareUrl: buildInviteLink(invitation.code),
  };
}

export function serializeAdminTransfer(transfer: AnyDoc): AdminTransferDTO {
  return {
    id: String(transfer._id),
    groupId: idOf(transfer.groupId) ?? '',
    type: transfer.type,
    appointmentType: transfer.appointmentType,
    fromUser: serializeBasicUser(transfer.fromUserId),
    toUser: serializeBasicUser(transfer.toUserId) ?? {
      id: idOf(transfer.toUserId) ?? '',
      name: 'Member',
    },
    effectiveFrom: isoOr(transfer.effectiveFrom, new Date().toISOString()),
    expiresAt: iso(transfer.expiresAt),
    reason: transfer.reason ?? null,
    createdAt: isoOr(transfer.createdAt, new Date().toISOString()),
    revokedAt: iso(transfer.revokedAt),
    performedBy: serializeBasicUser(transfer.performedBy),
  };
}

export function serializeNotification(notification: AnyDoc): NotificationDTO {
  return {
    id: String(notification._id),
    groupId: idOf(notification.groupId),
    type: notification.type,
    title: notification.title,
    body: notification.body,
    data: notification.data ?? null,
    readAt: iso(notification.readAt),
    createdAt: isoOr(notification.createdAt, new Date().toISOString()),
  };
}

export function serializeAuditLog(log: AnyDoc): AuditLogDTO {
  return {
    id: String(log._id),
    groupId: idOf(log.groupId) ?? '',
    action: log.action,
    actor: serializeBasicUser(log.actorId),
    entityType: log.entityType ?? null,
    entityId: log.entityId ?? null,
    reason: log.reason ?? null,
    ip: log.ip ?? null,
    createdAt: isoOr(log.createdAt, new Date().toISOString()),
    metadata: log.metadata ?? null,
  };
}

export function serializeMember(
  membership: AnyDoc,
  user: AnyDoc,
  stats: MemberStatsDTO,
): MemberDTO {
  const membershipDTO = serializeMembership(membership);
  return {
    id: membershipDTO.id,
    userId: idOf(user?._id) ?? membershipDTO.userId,
    name: user?.name ?? 'Member',
    username: user?.username ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? null,
    avatarUrl: user?.avatarUrl ?? null,
    role: membership.role,
    effectiveRole: membershipDTO.effectiveRole,
    tempAdminUntil: membershipDTO.tempAdminUntil,
    isOriginalOwner: membershipDTO.isOriginalOwner,
    status: membership.status,
    joinedAt: membershipDTO.joinedAt,
    nickname: membership.nickname ?? null,
    contributionOverrideMinor: membership.contributionOverrideMinor ?? null,
    stats,
  };
}

export function emptyMemberStats(): MemberStatsDTO {
  return {
    expectedMinor: 0,
    paidMinor: 0,
    remainingMinor: 0,
    status: 'UNPAID',
    contributionCount: 0,
  };
}

export function serializeSession(token: AnyDoc, currentFamilyId?: string): SessionDTO {
  return {
    id: token.familyId,
    deviceName: token.deviceName ?? undefined,
    platform: token.platform ?? undefined,
    ip: token.ip ?? undefined,
    createdAt: isoOr(token.createdAt, new Date().toISOString()),
    lastUsedAt: iso(token.lastUsedAt) ?? undefined,
    current: currentFamilyId ? token.familyId === currentFamilyId : false,
  };
}

export function serializeCategoryBreakdown(input: {
  categoryId: unknown;
  name: string;
  color?: string | null;
  icon?: string | null;
  amountMinor: number;
  count: number;
  percent?: number;
}): CategoryBreakdownDTO {
  return {
    categoryId: idOf(input.categoryId) ?? '',
    name: input.name,
    color: input.color ?? '#6C4EF6',
    icon: input.icon ?? null,
    amountMinor: input.amountMinor,
    count: input.count,
    percent:
      input.percent ?? Math.round((input.amountMinor / Math.max(input.amountMinor, 1)) * 1000) / 10,
  };
}
