import { useMemo } from 'react';
import {
  hasPermission,
  type GroupDTO,
  type MembershipDTO,
  type Permission,
} from '@hostelmate/shared';
import { useWorkspaceStore } from '@/store/workspace';

export interface ActiveGroup {
  groupId: string;
  group: GroupDTO | null;
  membership: MembershipDTO | null;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
  currency: string;
  can: (permission: Permission) => boolean;
  isOwner: boolean;
  isAdmin: boolean;
  ready: boolean;
}

export function useActiveGroup(): ActiveGroup {
  const groupId = useWorkspaceStore((state) => state.currentGroupId);
  const group = useWorkspaceStore((state) => state.currentGroup);
  const membership = useWorkspaceStore((state) => state.membership);
  const role = membership?.effectiveRole ?? 'MEMBER';
  const currency = group?.currency ?? 'PKR';

  return useMemo(
    () => ({
      groupId: groupId ?? '',
      group,
      membership,
      role,
      currency,
      can: (permission: Permission) => hasPermission(role, permission),
      isOwner: role === 'OWNER',
      isAdmin: role === 'OWNER' || role === 'ADMIN',
      ready: Boolean(groupId && group),
    }),
    [currency, group, groupId, membership, role],
  );
}
