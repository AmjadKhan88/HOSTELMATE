export const APP_NAME = 'HostelMate';
export const APP_SCHEME = 'hostelmate';
export const DEFAULT_CURRENCY = 'PKR';

export const ROLES = ['OWNER', 'ADMIN', 'MEMBER'] as const;
export type Role = (typeof ROLES)[number];
export type EffectiveRole = Role;

export const MEMBER_STATUSES = ['ACTIVE', 'SUSPENDED', 'LEFT'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const GROUP_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type GroupStatus = (typeof GROUP_STATUSES)[number];

export const TRANSACTION_TYPES = ['CONTRIBUTION', 'EXPENSE', 'ADJUSTMENT', 'REVERSAL'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const TRANSACTION_DIRECTIONS = ['IN', 'OUT'] as const;
export type TransactionDirection = (typeof TRANSACTION_DIRECTIONS)[number];

export const TRANSACTION_STATUSES = ['POSTED', 'REVERSED'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

export const REVERSAL_ADJUSTS = ['CONTRIBUTION', 'EXPENSE', 'ADJUSTMENT'] as const;
export type ReversalAdjusts = (typeof REVERSAL_ADJUSTS)[number];

export const PAYMENT_METHODS = [
  'CASH',
  'BANK_TRANSFER',
  'EASYPAISA',
  'JAZZCASH',
  'OTHER',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  EASYPAISA: 'Easypaisa',
  JAZZCASH: 'JazzCash',
  OTHER: 'Other',
};

export const CONTRIBUTION_PERIOD_TYPES = ['MONTHLY', 'WEEKLY', 'CUSTOM', 'ONE_TIME'] as const;
export type ContributionPeriodType = (typeof CONTRIBUTION_PERIOD_TYPES)[number];

export const CONTRIBUTION_PERIOD_STATUSES = ['OPEN', 'CLOSED'] as const;
export type ContributionPeriodStatus = (typeof CONTRIBUTION_PERIOD_STATUSES)[number];

export const PAYMENT_STATUSES = ['PAID', 'PARTIAL', 'UNPAID', 'OVERDUE'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const;
export type PaymentRequestStatus = (typeof PAYMENT_REQUEST_STATUSES)[number];

export const EXPENSE_STATUSES = ['POSTED', 'REVERSED'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];

export const CONTRIBUTION_STATUSES = ['POSTED', 'REVERSED'] as const;
export type ContributionStatus = (typeof CONTRIBUTION_STATUSES)[number];

export const ADMIN_APPOINTMENT_TYPES = ['TEMPORARY', 'PERMANENT'] as const;
export type AdminAppointmentType = (typeof ADMIN_APPOINTMENT_TYPES)[number];

export const ADMIN_TRANSFER_TYPES = [
  'APPOINTMENT',
  'REVOCATION',
  'OWNERSHIP_TRANSFER',
] as const;
export type AdminTransferType = (typeof ADMIN_TRANSFER_TYPES)[number];

export const INVITATION_STATUSES = ['ACTIVE', 'REVOKED', 'EXPIRED', 'EXHAUSTED'] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export const AUDIT_ACTIONS = [
  'AUTH_REGISTER',
  'AUTH_LOGIN',
  'AUTH_PASSWORD_RESET',
  'GROUP_CREATED',
  'GROUP_UPDATED',
  'MEMBER_JOINED',
  'MEMBER_UPDATED',
  'MEMBER_REMOVED',
  'INVITATION_CREATED',
  'INVITATION_REVOKED',
  'ADMIN_APPOINTED',
  'ADMIN_REVOKED',
  'OWNERSHIP_TRANSFERRED',
  'CONTRIBUTION_RECORDED',
  'CONTRIBUTION_REVERSED',
  'PAYMENT_REQUEST_SUBMITTED',
  'PAYMENT_REQUEST_APPROVED',
  'PAYMENT_REQUEST_REJECTED',
  'EXPENSE_RECORDED',
  'EXPENSE_REVERSED',
  'ADJUSTMENT_POSTED',
  'CATEGORY_CREATED',
  'CATEGORY_UPDATED',
  'CATEGORY_DEACTIVATED',
  'PERIOD_CREATED',
  'PERIOD_CLOSED',
  'REPORT_EXPORTED',
  'SETTINGS_UPDATED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const NOTIFICATION_TYPES = [
  'CONTRIBUTION_RECORDED',
  'EXPENSE_ADDED',
  'PAYMENT_REQUEST_SUBMITTED',
  'PAYMENT_REQUEST_APPROVED',
  'PAYMENT_REQUEST_REJECTED',
  'CONTRIBUTION_DUE_SOON',
  'CONTRIBUTION_OVERDUE',
  'ADMIN_CHANGED',
  'OWNERSHIP_TRANSFERRED',
  'MEMBER_JOINED',
  'MEMBER_REMOVED',
  'REPORT_AVAILABLE',
  'GENERAL',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const CURRENCIES = [
  { code: 'PKR', symbol: 'Rs.', label: 'Pakistani Rupee', minorUnit: 2 },
  { code: 'USD', symbol: '$', label: 'US Dollar', minorUnit: 2 },
  { code: 'EUR', symbol: '€', label: 'Euro', minorUnit: 2 },
  { code: 'GBP', symbol: '£', label: 'British Pound', minorUnit: 2 },
  { code: 'AED', symbol: 'AED', label: 'UAE Dirham', minorUnit: 2 },
  { code: 'SAR', symbol: 'SAR', label: 'Saudi Riyal', minorUnit: 2 },
] as const;

export type CurrencyCode = 'PKR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR';

export const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Vegetables', icon: 'leaf', color: '#16B364', slug: 'vegetables' },
  { name: 'Meat', icon: 'beef', color: '#E5484D', slug: 'meat' },
  { name: 'Chicken', icon: 'drumstick', color: '#F97316', slug: 'chicken' },
  { name: 'Rice', icon: 'grain', color: '#D6A423', slug: 'rice' },
  { name: 'Flour', icon: 'wheat', color: '#B7791F', slug: 'flour' },
  { name: 'Cooking Oil', icon: 'droplet', color: '#EAB308', slug: 'cooking-oil' },
  { name: 'Spices', icon: 'flame', color: '#DC2626', slug: 'spices' },
  { name: 'Milk', icon: 'milk', color: '#38BDF8', slug: 'milk' },
  { name: 'Bread', icon: 'bread', color: '#D97706', slug: 'bread' },
  { name: 'Fruits', icon: 'apple', color: '#F43F5E', slug: 'fruits' },
  { name: 'Gas', icon: 'fire', color: '#F97316', slug: 'gas' },
  { name: 'Water', icon: 'water', color: '#0EA5E9', slug: 'water' },
  { name: 'Cleaning Products', icon: 'sparkles', color: '#8B5CF6', slug: 'cleaning-products' },
  { name: 'Other', icon: 'shopping-bag', color: '#64748B', slug: 'other' },
] as const;

export const EXPORT_FORMATS = ['csv', 'xlsx', 'pdf'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export const GROUP_SETTINGS_DEFAULTS = {
  monthlyContributionMinor: 200000,
  weeklyContributionMinor: 0,
  contributionDeadlineDay: 5,
  weekStartsOn: 'monday' as const,
  memberReportExport: true,
  adminReportExport: true,
  receiptRequiredAboveMinor: 0,
  notifications: {
    onExpense: true,
    onContribution: true,
    deadlineReminders: true,
    onAdminChange: true,
    onMemberJoin: true,
  },
};

export const INVITE_EXPIRY_DAYS = 14;
export const ACCESS_TOKEN_TTL_MINUTES = 15;
export const REFRESH_TOKEN_TTL_DAYS = 30;
export const MAX_RECEIPT_BYTES = 8 * 1024 * 1024;
export const MAX_PAGE_SIZE = 100;

export const RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'application/pdf',
] as const;
