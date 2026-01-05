import type {
  AdminAppointmentType,
  AdminTransferType,
  AuditAction,
  ContributionPeriodStatus,
  ContributionPeriodType,
  ContributionStatus,
  CurrencyCode,
  EffectiveRole,
  ExpenseStatus,
  GroupStatus,
  InvitationStatus,
  MemberStatus,
  NotificationType,
  PaymentMethod,
  PaymentRequestStatus,
  PaymentStatus,
  ReversalAdjusts,
  Role,
  TransactionDirection,
  TransactionStatus,
  TransactionType,
} from './constants';

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface BasicUser {
  id: string;
  name: string;
  username?: string;
  avatarUrl?: string | null;
}

export interface UserDTO {
  id: string;
  name: string;
  username: string;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface AuthSessionDTO {
  user: UserDTO;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
}

export interface SessionDTO {
  id: string;
  deviceName?: string;
  platform?: string;
  ip?: string;
  createdAt: string;
  lastUsedAt?: string;
  current: boolean;
}

export interface GroupNotificationSettings {
  onExpense: boolean;
  onContribution: boolean;
  deadlineReminders: boolean;
  onAdminChange: boolean;
  onMemberJoin: boolean;
}

export interface GroupSettings {
  monthlyContributionMinor: number;
  weeklyContributionMinor: number;
  contributionDeadlineDay: number;
  weekStartsOn: 'monday' | 'sunday';
  memberReportExport: boolean;
  adminReportExport: boolean;
  receiptRequiredAboveMinor: number;
  notifications: GroupNotificationSettings;
}

export interface GroupDTO {
  id: string;
  name: string;
  description?: string | null;
  avatarUrl?: string | null;
  currency: CurrencyCode | string;
  ownerId: string;
  status: GroupStatus;
  settings: GroupSettings;
  createdAt: string;
}

export interface MembershipDTO {
  id: string;
  groupId: string;
  userId: string;
  role: Role;
  effectiveRole: EffectiveRole;
  tempAdminUntil?: string | null;
  isOriginalOwner: boolean;
  status: MemberStatus;
  joinedAt: string;
  nickname?: string | null;
  contributionOverrideMinor?: number | null;
}

export interface GroupWithMembershipDTO {
  group: GroupDTO;
  membership: MembershipDTO;
}

export interface GroupSummaryDTO extends GroupWithMembershipDTO {
  memberCount: number;
}

export interface MemberStatsDTO {
  expectedMinor: number;
  paidMinor: number;
  remainingMinor: number;
  status: PaymentStatus;
  periodId?: string | null;
  periodTitle?: string | null;
  deadline?: string | null;
  contributionCount: number;
}

export interface MemberDTO {
  id: string;
  userId: string;
  name: string;
  username: string;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
  role: Role;
  effectiveRole: EffectiveRole;
  tempAdminUntil?: string | null;
  isOriginalOwner: boolean;
  status: MemberStatus;
  joinedAt: string;
  nickname?: string | null;
  contributionOverrideMinor?: number | null;
  stats: MemberStatsDTO;
}

export interface MemberDetailDTO extends MemberDTO {
  totalContributedMinor: number;
  recentContributions: ContributionDTO[];
  periods: PeriodMemberStatusDTO[];
}

export interface WalletDTO {
  groupId: string;
  currency: string;
  openingBalanceMinor: number;
  contributionsMinor: number;
  expensesMinor: number;
  adjustmentsMinor: number;
  balanceMinor: number;
  pendingContributionsMinor: number;
  transactionCount: number;
  lastSequence: number;
  updatedAt: string;
}

export interface WalletVerificationDTO {
  valid: boolean;
  cachedBalanceMinor: number;
  computedBalanceMinor: number;
  differenceMinor: number;
  transactionCount: number;
  checkedAt: string;
}

export interface TransactionDTO {
  id: string;
  reference: string;
  groupId: string;
  sequence: number;
  type: TransactionType;
  direction: TransactionDirection;
  amountMinor: number;
  currency: string;
  balanceAfterMinor: number;
  status: TransactionStatus;
  description: string;
  occurredAt: string;
  createdAt: string;
  member?: BasicUser | null;
  recordedBy: BasicUser;
  category?: { id?: string | null; name: string; icon?: string | null; color?: string | null } | null;
  receiptUrl?: string | null;
  paymentMethod?: PaymentMethod | null;
  contributionId?: string | null;
  expenseId?: string | null;
  reversalOf?: string | null;
  relatedTransactionId?: string | null;
  adjusts?: ReversalAdjusts | null;
  reversalReason?: string | null;
  periodId?: string | null;
  referenceLabel?: string | null;
  auditTrail?: AuditLogDTO[];
}

export interface ContributionDTO {
  id: string;
  groupId: string;
  memberId: string;
  member?: BasicUser | null;
  periodId?: string | null;
  periodTitle?: string | null;
  amountMinor: number;
  currency: string;
  paymentMethod: PaymentMethod;
  description?: string | null;
  occurredAt: string;
  status: ContributionStatus;
  receiptUrl?: string | null;
  transactionId?: string | null;
  reference?: string | null;
  recordedBy?: BasicUser | null;
  createdAt: string;
}

export interface ContributionPeriodOverrideDTO {
  memberId: string;
  amountMinor: number;
}

export interface PeriodMemberStatusDTO {
  memberId: string;
  userId: string;
  name: string;
  avatarUrl?: string | null;
  expectedMinor: number;
  paidMinor: number;
  remainingMinor: number;
  status: PaymentStatus;
  contributionsCount: number;
  periodId?: string | null;
  periodTitle?: string | null;
  startsAt?: string | null;
  deadline?: string | null;
}

export interface ContributionPeriodStatsDTO {
  expectedTotalMinor: number;
  collectedTotalMinor: number;
  membersTotal: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
  overdueCount: number;
}

export interface ContributionPeriodDTO {
  id: string;
  groupId: string;
  title: string;
  periodType: ContributionPeriodType;
  defaultAmountMinor: number;
  currency: string;
  startsAt: string;
  deadline: string;
  status: ContributionPeriodStatus;
  overrides: ContributionPeriodOverrideDTO[];
  createdBy?: BasicUser | null;
  createdAt: string;
  stats?: ContributionPeriodStatsDTO;
  members?: PeriodMemberStatusDTO[];
}

export interface ExpenseDTO {
  id: string;
  groupId: string;
  amountMinor: number;
  currency: string;
  category: { id: string; name: string; icon?: string | null; color?: string | null };
  description: string;
  purchasedAt: string;
  purchasedBy: BasicUser;
  recordedBy: BasicUser;
  receiptUrl?: string | null;
  paymentMethod?: PaymentMethod | null;
  status: ExpenseStatus;
  transactionId?: string | null;
  reference?: string | null;
  createdAt: string;
}

export interface ExpenseCategoryDTO {
  id: string;
  groupId: string;
  name: string;
  slug: string;
  icon: string;
  color: string;
  isDefault: boolean;
  isActive: boolean;
  usageCount?: number;
}

export interface PaymentRequestDTO {
  id: string;
  groupId: string;
  memberId: string;
  member?: BasicUser | null;
  periodId?: string | null;
  periodTitle?: string | null;
  amountMinor: number;
  currency: string;
  paymentMethod: PaymentMethod;
  note?: string | null;
  proofUrl?: string | null;
  status: PaymentRequestStatus;
  reviewedBy?: BasicUser | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  contributionId?: string | null;
  createdAt: string;
}

export interface InvitationDTO {
  id: string;
  groupId: string;
  code: string;
  role: Role;
  status: InvitationStatus;
  expiresAt: string;
  maxUses: number;
  uses: number;
  createdAt: string;
  createdBy?: BasicUser | null;
  acceptedBy?: { userId: string; name: string; at: string }[];
  shareUrl: string;
}

export interface InvitationPreviewDTO {
  code: string;
  group: {
    id: string;
    name: string;
    avatarUrl?: string | null;
    memberCount: number;
    currency: string;
  };
  role: Role;
  expiresAt: string;
  alreadyMember: boolean;
}

export interface AdminTransferDTO {
  id: string;
  groupId: string;
  type: AdminTransferType;
  appointmentType: AdminAppointmentType;
  fromUser?: BasicUser | null;
  toUser: BasicUser;
  effectiveFrom: string;
  expiresAt?: string | null;
  reason?: string | null;
  createdAt: string;
  revokedAt?: string | null;
  performedBy?: BasicUser | null;
}

export interface AdminOverviewDTO {
  owner: MemberDTO;
  admins: MemberDTO[];
  history: AdminTransferDTO[];
}

export interface AuditLogDTO {
  id: string;
  groupId: string;
  action: AuditAction | string;
  actor?: BasicUser | null;
  entityType?: string | null;
  entityId?: string | null;
  reason?: string | null;
  ip?: string | null;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
}

export interface NotificationDTO {
  id: string;
  groupId?: string | null;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  readAt?: string | null;
  createdAt: string;
}

export interface DashboardMonthStats {
  openingBalanceMinor: number;
  closingBalanceMinor: number;
  contributionsMinor: number;
  expensesMinor: number;
  transactionCount: number;
}

export interface DashboardTodayStats {
  contributionsMinor: number;
  expensesMinor: number;
  purchaseCount: number;
  contributionCount: number;
}

export interface DashboardDTO {
  group: GroupDTO;
  membership: MembershipDTO;
  wallet: WalletDTO;
  myStats: MemberStatsDTO;
  activePeriod: ContributionPeriodDTO | null;
  month: DashboardMonthStats;
  today: DashboardTodayStats;
  recentTransactions: TransactionDTO[];
  memberCount: number;
  membersSummary: {
    paid: number;
    partial: number;
    unpaid: number;
    overdue: number;
  };
  pendingPaymentRequests: number;
}

export interface CategoryBreakdownDTO {
  categoryId: string;
  name: string;
  color: string;
  icon?: string | null;
  amountMinor: number;
  count: number;
  percent: number;
}

export interface MemberContributionBreakdownDTO {
  memberId: string;
  name: string;
  avatarUrl?: string | null;
  amountMinor: number;
  count: number;
}

export interface DailyBreakdownDTO {
  date: string;
  contributionsMinor: number;
  expensesMinor: number;
  balanceMinor: number;
}

export interface ReportSummaryDTO {
  range: { from: string; to: string; label: string };
  currency: string;
  openingBalanceMinor: number;
  totalContributionsMinor: number;
  totalExpensesMinor: number;
  netAdjustmentsMinor: number;
  closingBalanceMinor: number;
  transactionCount: number;
  contributionsByMember: MemberContributionBreakdownDTO[];
  expensesByCategory: CategoryBreakdownDTO[];
  daily: DailyBreakdownDTO[];
  highestSpendingCategory: CategoryBreakdownDTO | null;
  previousPeriod?: {
    totalContributionsMinor: number;
    totalExpensesMinor: number;
  };
  canExport: boolean;
  exportFormats: string[];
}

export interface UploadDTO {
  url: string;
  publicId?: string | null;
  provider: 'cloudinary' | 'local';
  mimeType?: string;
  bytes?: number;
}

export interface GroupInviteInfoDTO {
  inviteCode: string;
  shareUrl: string;
  qrPayload: string;
  expiresAt: string;
}

export interface OkDTO {
  success: true;
  message?: string;
}

export interface HealthDTO {
  status: 'ok' | 'degraded';
  db: 'connected' | 'disconnected';
  uptime: number;
  timestamp: string;
}
