import { QueryClient } from '@tanstack/react-query';
import { normalizeApiError } from '@/lib/api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        const normalized = normalizeApiError(error);
        if (normalized.status >= 400 && normalized.status < 500) return false;
        return failureCount < 1;
      },
    },
    mutations: {
      retry: 0,
    },
  },
});

export const queryKeys = {
  me: ['me'] as const,
  groups: ['groups'] as const,
  group: (groupId: string) => ['group', groupId] as const,
  dashboard: (groupId: string) => ['group', groupId, 'dashboard'] as const,
  wallet: (groupId: string) => ['group', groupId, 'wallet'] as const,
  transactions: (groupId: string, filters?: Record<string, unknown>) =>
    ['group', groupId, 'transactions', filters ?? {}] as const,
  transaction: (groupId: string, id: string) => ['group', groupId, 'transaction', id] as const,
  members: (groupId: string) => ['group', groupId, 'members'] as const,
  member: (groupId: string, userId: string) => ['group', groupId, 'member', userId] as const,
  periods: (groupId: string) => ['group', groupId, 'periods'] as const,
  period: (groupId: string, periodId: string) =>
    ['group', groupId, 'period', periodId] as const,
  contributions: (groupId: string, filters?: Record<string, unknown>) =>
    ['group', groupId, 'contributions', filters ?? {}] as const,
  paymentRequests: (groupId: string, filters?: Record<string, unknown>) =>
    ['group', groupId, 'payment-requests', filters ?? {}] as const,
  categories: (groupId: string) => ['group', groupId, 'categories'] as const,
  report: (groupId: string, params?: Record<string, unknown>) =>
    ['group', groupId, 'report', params ?? {}] as const,
  admins: (groupId: string) => ['group', groupId, 'admins'] as const,
  invitations: (groupId: string) => ['group', groupId, 'invitations'] as const,
  audit: (groupId: string, page?: number) => ['group', groupId, 'audit', page ?? 1] as const,
  notifications: (filters?: Record<string, unknown>) =>
    ['notifications', filters ?? {}] as const,
  unread: ['notifications', 'unread'] as const,
  sessions: ['sessions'] as const,
};

export async function invalidateGroupData(groupId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.groups }),
    queryClient.invalidateQueries({ queryKey: queryKeys.notifications() }),
    queryClient.invalidateQueries({ queryKey: queryKeys.unread }),
  ]);
}

export async function invalidateNotifications(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    queryClient.invalidateQueries({ queryKey: queryKeys.unread }),
  ]);
}

export async function invalidateMe(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: queryKeys.me });
  await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
}
