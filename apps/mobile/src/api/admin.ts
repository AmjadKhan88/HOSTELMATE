import type {
  AdminOverviewDTO,
  NotificationDTO,
  Paginated,
} from '@hostelmate/shared';
import {
  deleteData,
  getData,
  getPaginated,
  postData,
  type PaginatedData,
} from '@/lib/api';

export const adminApi = {
  overview(groupId: string) {
    return getData<AdminOverviewDTO>(`/groups/${groupId}/admins`);
  },
  appoint(
    groupId: string,
    input: {
      memberId: string;
      appointmentType: 'TEMPORARY' | 'PERMANENT';
      expiresAt?: string;
      reason?: string;
    },
  ) {
    return postData<AdminOverviewDTO>(`/groups/${groupId}/admins`, input);
  },
  revoke(groupId: string, input: { memberId: string; reason: string }) {
    return postData<AdminOverviewDTO>(`/groups/${groupId}/admins/revoke`, input);
  },
  transferOwnership(
    groupId: string,
    input: { memberId: string; confirmText: string; reason?: string },
  ) {
    return postData<AdminOverviewDTO>(
      `/groups/${groupId}/ownership-transfer`,
      input,
    );
  },
};

export const notificationApi = {
  list(
    filters: { page?: number; limit?: number; unread?: boolean } = {},
  ): Promise<PaginatedData<NotificationDTO>> {
    return getPaginated<NotificationDTO>('/notifications', { params: filters });
  },
  unreadCount() {
    return getData<{ unread: number }>('/notifications/unread-count');
  },
  markRead(notificationId: string) {
    return postData<{ success: true }>(
      `/notifications/${notificationId}/read`,
    );
  },
  markAllRead() {
    return postData<{ success: true; updated: number }>('/notifications/read-all');
  },
  removePushToken(token: string) {
    return deleteData<{ success: true }>('/users/push-token', {
      data: { token },
    });
  },
};

export type { Paginated };
