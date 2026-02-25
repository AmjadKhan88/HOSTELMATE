import type {
  AuditLogDTO,
  CreateGroupInput,
  CreateInvitationInput,
  DashboardDTO,
  GroupDTO,
  GroupSummaryDTO,
  GroupWithMembershipDTO,
  InvitationDTO,
  InvitationPreviewDTO,
  MemberDetailDTO,
  MemberDTO,
  MembershipDTO,
  UpdateGroupInput,
} from '@hostelmate/shared';
import {
  deleteData,
  getData,
  getPaginated,
  patchData,
  postData,
  type PaginatedData,
} from '@/lib/api';
import type { OkPayload } from './auth';

export interface GroupDetailDTO {
  group: GroupDTO;
  membership: MembershipDTO;
  memberCount: number;
}

export const groupApi = {
  list() {
    return getData<GroupSummaryDTO[]>('/groups');
  },
  create(input: CreateGroupInput) {
    return postData<GroupWithMembershipDTO>('/groups', input);
  },
  detail(groupId: string) {
    return getData<GroupDetailDTO>(`/groups/${groupId}`);
  },
  update(groupId: string, input: UpdateGroupInput) {
    return patchData<GroupDTO>(`/groups/${groupId}`, input);
  },
  dashboard(groupId: string) {
    return getData<DashboardDTO>(`/groups/${groupId}/dashboard`);
  },
  members(groupId: string) {
    return getData<MemberDTO[]>(`/groups/${groupId}/members`);
  },
  member(groupId: string, userId: string) {
    return getData<MemberDetailDTO>(`/groups/${groupId}/members/${userId}`);
  },
  updateMember(
    groupId: string,
    userId: string,
    input: {
      nickname?: string;
      contributionOverrideMinor?: number | null;
      status?: 'ACTIVE' | 'SUSPENDED';
    },
  ) {
    return patchData<MemberDTO>(`/groups/${groupId}/members/${userId}`, input);
  },
  removeMember(groupId: string, userId: string) {
    return deleteData<OkPayload>(`/groups/${groupId}/members/${userId}`);
  },
  audit(groupId: string, page = 1, limit = 20): Promise<PaginatedData<AuditLogDTO>> {
    return getPaginated<AuditLogDTO>(`/groups/${groupId}/audit-logs`, {
      params: { page, limit },
    });
  },
};

export const invitationApi = {
  list(groupId: string) {
    return getData<InvitationDTO[]>(`/groups/${groupId}/invitations`);
  },
  create(groupId: string, input: CreateInvitationInput) {
    return postData<InvitationDTO>(`/groups/${groupId}/invitations`, input);
  },
  revoke(groupId: string, invitationId: string) {
    return deleteData<OkPayload>(`/groups/${groupId}/invitations/${invitationId}`);
  },
  preview(code: string) {
    return getData<InvitationPreviewDTO>(`/invitations/${encodeURIComponent(code)}/preview`);
  },
  join(code: string) {
    return postData<GroupWithMembershipDTO>('/invitations/join', { code });
  },
};
