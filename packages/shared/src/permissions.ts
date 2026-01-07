import type { EffectiveRole, Role } from './constants';

/**
 * Canonical permission catalogue. The backend enforces these; the mobile UI only
 * uses them to hide actions that would be rejected anyway.
 */
export const PERMISSIONS = {
  viewWallet: 'viewWallet',
  viewMembers: 'viewMembers',
  viewReports: 'viewReports',
  viewTransactions: 'viewTransactions',
  recordContribution: 'recordContribution',
  recordExpense: 'recordExpense',
  manageCategories: 'manageCategories',
  approvePayments: 'approvePayments',
  submitPaymentRequest: 'submitPaymentRequest',
  inviteMembers: 'inviteMembers',
  manageMemberSettings: 'manageMemberSettings',
  removeMembers: 'removeMembers',
  appointTemporaryAdmin: 'appointTemporaryAdmin',
  appointPermanentAdmin: 'appointPermanentAdmin',
  revokeAdmin: 'revokeAdmin',
  transferOwnership: 'transferOwnership',
  adjustLedger: 'adjustLedger',
  reverseOwnTransaction: 'reverseOwnTransaction',
  reverseAnyTransaction: 'reverseAnyTransaction',
  manageGroupSettings: 'manageGroupSettings',
  manageContributionPeriods: 'manageContributionPeriods',
  viewAuditLog: 'viewAuditLog',
  exportReports: 'exportReports',
  manageSessions: 'manageSessions',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const MEMBER_PERMISSIONS: Permission[] = [
  PERMISSIONS.viewWallet,
  PERMISSIONS.viewMembers,
  PERMISSIONS.viewReports,
  PERMISSIONS.viewTransactions,
  PERMISSIONS.submitPaymentRequest,
  PERMISSIONS.exportReports,
  PERMISSIONS.manageSessions,
];

const ADMIN_PERMISSIONS: Permission[] = [
  ...MEMBER_PERMISSIONS,
  PERMISSIONS.recordContribution,
  PERMISSIONS.recordExpense,
  PERMISSIONS.manageCategories,
  PERMISSIONS.approvePayments,
  PERMISSIONS.inviteMembers,
  PERMISSIONS.appointTemporaryAdmin,
  PERMISSIONS.revokeAdmin,
  PERMISSIONS.reverseOwnTransaction,
  PERMISSIONS.manageGroupSettings,
  PERMISSIONS.manageContributionPeriods,
  PERMISSIONS.manageMemberSettings,
];

const OWNER_PERMISSIONS: Permission[] = [
  ...ADMIN_PERMISSIONS,
  PERMISSIONS.removeMembers,
  PERMISSIONS.appointPermanentAdmin,
  PERMISSIONS.transferOwnership,
  PERMISSIONS.adjustLedger,
  PERMISSIONS.reverseAnyTransaction,
  PERMISSIONS.viewAuditLog,
];

const ROLE_PERMISSIONS: Record<EffectiveRole, Set<Permission>> = {
  OWNER: new Set(OWNER_PERMISSIONS),
  ADMIN: new Set(ADMIN_PERMISSIONS),
  MEMBER: new Set(MEMBER_PERMISSIONS),
};

export function hasPermission(role: EffectiveRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function permissionsForRole(role: EffectiveRole): Permission[] {
  return Array.from(ROLE_PERMISSIONS[role] ?? []);
}

export function canManageFinances(role: EffectiveRole): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

/**
 * Resolve the live role of a membership. Temporary admin rights automatically
 * expire without requiring a write; this function is called on every request.
 */
export function resolveEffectiveRole(params: {
  role: Role;
  /** Historical founder marker only — never grants ownership authority. */
  isOriginalOwner?: boolean;
  tempAdminUntil?: string | Date | null;
  now?: Date;
}): EffectiveRole {
  const { role } = params;
  if (role === 'OWNER') return 'OWNER';
  if (role === 'ADMIN') {
    if (!params.tempAdminUntil) return 'ADMIN';
    const until = new Date(params.tempAdminUntil).getTime();
    const now = (params.now ?? new Date()).getTime();
    return until > now ? 'ADMIN' : 'MEMBER';
  }
  return 'MEMBER';
}

export function isAdminRole(role: EffectiveRole): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}
