import { useMemo } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type {
  AuditLogDTO,
  ContributionPeriodDTO,
  ExpenseCategoryDTO,
  MemberDTO,
  NotificationDTO,
  PaymentRequestDTO,
  ReportSummaryDTO,
  TransactionDTO,
  WalletDTO,
} from '@hostelmate/shared';
import { adminApi, notificationApi } from '@/api/admin';
import { authApi } from '@/api/auth';
import { groupApi, invitationApi } from '@/api/groups';
import {
  categoryApi,
  paymentRequestApi,
  periodApi,
  reportApi,
  transactionApi,
  walletApi,
  type TransactionListFilters,
} from '@/api/finance';
import { queryKeys } from '@/lib/query';
import { useActiveGroup } from '@/hooks/useGroup';

export function useDashboard() {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.dashboard(groupId),
    queryFn: () => groupApi.dashboard(groupId),
    enabled: ready,
  });
}

export function useWallet(options?: { enabled?: boolean }) {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.wallet(groupId),
    queryFn: () => walletApi.get(groupId),
    enabled: ready && (options?.enabled ?? true),
  });
}

export function useMembers() {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.members(groupId),
    queryFn: () => groupApi.members(groupId),
    enabled: ready,
  });
}

export function useMember(userId: string) {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.member(groupId, userId),
    queryFn: () => groupApi.member(groupId, userId),
    enabled: ready && Boolean(userId),
  });
}

export function usePeriods() {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.periods(groupId),
    queryFn: () => periodApi.list(groupId),
    enabled: ready,
  });
}

export function usePeriod(periodId: string) {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.period(groupId, periodId),
    queryFn: () => periodApi.get(groupId, periodId),
    enabled: ready && Boolean(periodId),
  });
}

export function useCategories() {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.categories(groupId),
    queryFn: () => categoryApi.list(groupId),
    enabled: ready,
  });
}

export function useTransactions(filters: TransactionListFilters = {}, limit = 20) {
  const { groupId, ready } = useActiveGroup();
  const stableFilters = useMemo(() => filters, [JSON.stringify(filters)]);
  const query = useInfiniteQuery({
    queryKey: queryKeys.transactions(groupId, { ...stableFilters, limit }),
    queryFn: ({ pageParam }) =>
      transactionApi.list(groupId, { ...stableFilters, page: pageParam, limit }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.pages ? lastPage.meta.page + 1 : undefined,
    enabled: ready,
  });

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );

  return { ...query, items };
}

export function useTransaction(transactionId: string) {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.transaction(groupId, transactionId),
    queryFn: () => transactionApi.get(groupId, transactionId),
    enabled: ready && Boolean(transactionId),
  });
}

export function usePaymentRequests(
  filters: { status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'; memberId?: string } = {},
) {
  const { groupId, ready } = useActiveGroup();
  const stableFilters = useMemo(() => filters, [JSON.stringify(filters)]);
  return useQuery({
    queryKey: queryKeys.paymentRequests(groupId, stableFilters),
    queryFn: () => paymentRequestApi.list(groupId, { ...stableFilters, limit: 50 }),
    enabled: ready,
  });
}

export function useReport(
  params: {
    period?: 'week' | 'month' | 'last_month' | 'custom';
    from?: string;
    to?: string;
    groupBy?: 'day' | 'week' | 'month';
  } = {},
) {
  const { groupId, ready } = useActiveGroup();
  const stableParams = useMemo(() => params, [JSON.stringify(params)]);
  return useQuery({
    queryKey: queryKeys.report(groupId, stableParams),
    queryFn: () => reportApi.summary(groupId, stableParams),
    enabled: ready,
  });
}

export function useAdmins() {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.admins(groupId),
    queryFn: () => adminApi.overview(groupId),
    enabled: ready,
  });
}

export function useInvitations() {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.invitations(groupId),
    queryFn: () => invitationApi.list(groupId),
    enabled: ready,
  });
}

export function useAuditLogs(page = 1) {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: queryKeys.audit(groupId, page),
    queryFn: () => groupApi.audit(groupId, page, 20),
    enabled: ready,
    placeholderData: (previous) => previous,
  });
}

export function useNotifications(
  limit = 20,
  filters: { unread?: boolean } = {},
) {
  const stableFilters = useMemo(() => filters, [JSON.stringify(filters)]);
  return useInfiniteQuery({
    queryKey: queryKeys.notifications({ limit, ...stableFilters }),
    queryFn: ({ pageParam }) =>
      notificationApi.list({ page: pageParam, limit, ...stableFilters }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.pages ? lastPage.meta.page + 1 : undefined,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: queryKeys.unread,
    queryFn: () => notificationApi.unreadCount(),
    refetchInterval: 45_000,
  });
}

export function useSessions() {
  return useQuery({
    queryKey: queryKeys.sessions,
    queryFn: () => authApi.sessions(),
  });
}

export function useWalletVerification(enabled: boolean) {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: [...queryKeys.wallet(groupId), 'verify'],
    queryFn: () => walletApi.verify(groupId),
    enabled: ready && enabled,
  });
}

export function useGroupDetail() {
  const { groupId, ready } = useActiveGroup();
  return useQuery({
    queryKey: [...queryKeys.group(groupId), 'detail'],
    queryFn: () => groupApi.detail(groupId),
    enabled: ready,
  });
}

export type { AuditLogDTO, ContributionPeriodDTO, ExpenseCategoryDTO, MemberDTO, NotificationDTO, PaymentRequestDTO, ReportSummaryDTO, TransactionDTO, WalletDTO };
