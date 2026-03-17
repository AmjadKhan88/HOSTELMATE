import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import {
  formatRelativeTime,
  type NotificationDTO,
  type NotificationType,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Badge, SegmentedControl, toast } from '@/components/ui/misc';
import {
  AppHeader,
  EmptyState,
  ErrorState,
  Screen,
  ScreenSkeleton,
  refreshControlProps,
} from '@/components/ui/layout';
import { notificationApi } from '@/api/admin';
import { getErrorMessage } from '@/lib/api';
import { invalidateNotifications } from '@/lib/query';
import { useNotifications, useUnreadCount } from '@/hooks/queries';
import { useWorkspaceStore } from '@/store/workspace';
import { palette } from '@/theme/palette';

type Filter = 'all' | 'unread';

const filterOptions: Array<{ label: string; value: Filter }> = [
  { label: 'All', value: 'all' },
  { label: 'Unread', value: 'unread' },
];

function notificationVisual(type: NotificationType): {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  color: string;
  background: string;
} {
  switch (type) {
    case 'CONTRIBUTION_RECORDED':
    case 'CONTRIBUTION_DUE_SOON':
    case 'CONTRIBUTION_OVERDUE':
      return { icon: 'wallet-outline', color: palette.success, background: palette.successSoft };
    case 'EXPENSE_ADDED':
      return { icon: 'cart-outline', color: palette.danger, background: palette.dangerSoft };
    case 'PAYMENT_REQUEST_SUBMITTED':
    case 'PAYMENT_REQUEST_APPROVED':
    case 'PAYMENT_REQUEST_REJECTED':
      return { icon: 'receipt-outline', color: palette.warning, background: palette.warningSoft };
    case 'ADMIN_CHANGED':
    case 'OWNERSHIP_TRANSFERRED':
      return { icon: 'shield-outline', color: palette.primary, background: palette.primaryPale };
    case 'MEMBER_JOINED':
    case 'MEMBER_REMOVED':
      return { icon: 'people-outline', color: '#0EA5E9', background: '#E6F6FE' };
    case 'REPORT_AVAILABLE':
      return { icon: 'bar-chart-outline', color: '#8B5CF6', background: '#F2EDFF' };
    default:
      return { icon: 'notifications-outline', color: palette.inkMuted, background: palette.lilac };
  }
}

function dataString(notification: NotificationDTO, key: string): string | null {
  const value = notification.data?.[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>('all');
  const notifications = useNotifications(25, {
    unread: filter === 'unread' ? true : undefined,
  });
  const unread = useUnreadCount();
  const currentGroupId = useWorkspaceStore((state) => state.currentGroupId);
  const [markingAll, setMarkingAll] = useState(false);

  const markReadMutation = useMutation({
    mutationFn: (notificationId: string) => notificationApi.markRead(notificationId),
    onSuccess: () => void invalidateNotifications(),
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const markAllMutation = useMutation({
    mutationFn: notificationApi.markAllRead,
    onMutate: () => setMarkingAll(true),
    onSuccess: async () => {
      await invalidateNotifications();
      toast.success('All notifications marked as read.');
    },
    onError: (error) => toast.error(getErrorMessage(error)),
    onSettled: () => setMarkingAll(false),
  });

  const openNotification = async (notification: NotificationDTO) => {
    if (!notification.readAt) markReadMutation.mutate(notification.id);

    const groupId = dataString(notification, 'groupId') ?? notification.groupId ?? null;
    if (groupId && groupId !== currentGroupId) {
      try {
        await useWorkspaceStore.getState().selectGroup(groupId);
      } catch {
        toast.error('This hostel is no longer available.');
        return;
      }
    }

    const periodId = dataString(notification, 'periodId');
    const requestId = dataString(notification, 'requestId');
    const expenseId = dataString(notification, 'expenseId');

    if (periodId) {
      router.push(`/periods/${periodId}`);
      return;
    }
    if (requestId) {
      router.push('/payment-requests');
      return;
    }
    if (
      notification.type === 'ADMIN_CHANGED' ||
      notification.type === 'OWNERSHIP_TRANSFERRED'
    ) {
      router.push('/admins');
      return;
    }
    if (
      notification.type === 'MEMBER_JOINED' ||
      notification.type === 'MEMBER_REMOVED'
    ) {
      router.push('/members');
      return;
    }
    if (expenseId || notification.type === 'EXPENSE_ADDED') {
      router.push('/transactions');
    }
  };

  if (notifications.isLoading) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Notifications" subtitle="Activity from your hostels" />
        <ScreenSkeleton rows={6} />
      </Screen>
    );
  }

  if (notifications.isError) {
    return (
      <Screen edges={['top']} contentContainerClassName="px-5">
        <AppHeader title="Notifications" subtitle="Activity from your hostels" />
        <ErrorState
          title="Could not load notifications"
          message={getErrorMessage(notifications.error)}
          onRetry={() => void notifications.refetch()}
        />
      </Screen>
    );
  }

  const items = notifications.data?.pages.flatMap((page) => page.items) ?? [];
  const unreadCount = unread.data?.unread ?? 0;

  return (
    <Screen
      scroll
      edges={['top']}
      contentContainerClassName="px-5 pb-10"
      refreshControl={refreshControlProps(
        notifications.isRefetching,
        () => void Promise.all([notifications.refetch(), unread.refetch()]),
      )}
    >
      <AppHeader
        title="Notifications"
        subtitle="Activity from your hostels"
        right={
          unreadCount > 0 ? (
            <Pressable
              onPress={() => markAllMutation.mutate()}
              disabled={markingAll}
              className="rounded-full bg-primary-pale px-3 py-2 active:opacity-60"
            >
              <AppText variant="captionStrong" tone="primary" className="text-[10px]">
                {markingAll ? 'Marking…' : 'Mark all read'}
              </AppText>
            </Pressable>
          ) : undefined
        }
      />

      <View className="mt-4">
        <SegmentedControl options={filterOptions} value={filter} onChange={setFilter} />
      </View>

      {unreadCount > 0 ? (
        <View className="mt-3 flex-row items-center justify-between rounded-[18px] bg-primary-wash px-4 py-3">
          <View className="flex-row items-center gap-2">
            <View className="h-2 w-2 rounded-full bg-primary" />
            <AppText variant="captionStrong" tone="primary">
              {unreadCount} unread {unreadCount === 1 ? 'update' : 'updates'}
            </AppText>
          </View>
          <Badge label="Live" tone="primary" />
        </View>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon="notifications-outline"
          title={filter === 'unread' ? 'You are all caught up' : 'Nothing here yet'}
          message={
            filter === 'unread'
              ? 'New contributions, expenses and payment reviews will show up here.'
              : 'Activity from all of your hostel workspaces will appear here.'
          }
          actionLabel={filter === 'unread' ? 'View all notifications' : undefined}
          onAction={filter === 'unread' ? () => setFilter('all') : undefined}
        />
      ) : (
        <View className="mt-4 gap-3">
          {items.map((notification) => {
            const visual = notificationVisual(notification.type);
            const isUnread = !notification.readAt;
            return (
              <Pressable
                key={notification.id}
                onPress={() => void openNotification(notification)}
                className={
                  isUnread
                    ? 'rounded-[22px] border border-primary/20 bg-white px-4 py-4 active:opacity-75'
                    : 'rounded-[22px] border border-line/60 bg-white/80 px-4 py-4 active:opacity-75'
                }
              >
                <View className="flex-row items-start gap-3">
                  <View
                    className="h-10 w-10 items-center justify-center rounded-[13px]"
                    style={{ backgroundColor: visual.background }}
                  >
                    <Ionicons name={visual.icon} size={19} color={visual.color} />
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-start gap-2">
                      <AppText
                        variant={isUnread ? 'bodyStrong' : 'body'}
                        numberOfLines={2}
                        className="flex-1"
                      >
                        {notification.title}
                      </AppText>
                      {isUnread ? <View className="mt-1.5 h-2 w-2 rounded-full bg-primary" /> : null}
                    </View>
                    <AppText variant="caption" tone="muted" className="mt-1 leading-[17px]">
                      {notification.body}
                    </AppText>
                    <View className="mt-2 flex-row items-center gap-1.5">
                      <AppText variant="caption" tone="faint" className="text-[10px]">
                        {formatRelativeTime(notification.createdAt)}
                      </AppText>
                      {notification.groupId ? (
                        <>
                          <View className="h-1 w-1 rounded-full bg-line" />
                          <AppText variant="caption" tone="faint" className="text-[10px]">
                            Hostel workspace
                          </AppText>
                        </>
                      ) : null}
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={15} color={palette.inkFaint} className="mt-1" />
                </View>
              </Pressable>
            );
          })}

          {notifications.hasNextPage ? (
            <Button
              title={notifications.isFetchingNextPage ? 'Loading older activity…' : 'Load older activity'}
              variant="secondary"
              loading={notifications.isFetchingNextPage}
              onPress={() => void notifications.fetchNextPage()}
              className="mt-1"
            />
          ) : (
            <AppText variant="caption" tone="faint" className="mt-2 text-center text-[10px]">
              You have reached the beginning of your activity.
            </AppText>
          )}
        </View>
      )}

      <View className="mt-6 flex-row items-center justify-center gap-1.5">
        <Ionicons name="shield-checkmark-outline" size={12} color={palette.inkFaint} />
        <AppText variant="caption" tone="faint" className="text-[10px]">
          Notifications are private to your account
        </AppText>
      </View>
    </Screen>
  );
}
