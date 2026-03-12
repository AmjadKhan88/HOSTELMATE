import { useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  formatMoney,
  type MemberDTO,
} from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { IconButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge, Card, ProgressBar } from '@/components/ui/misc';
import {
  EmptyState,
  ErrorState,
  refreshControlProps,
  Screen,
  ScreenSkeleton,
} from '@/components/ui/layout';
import { MemberRow } from '@/components/data-rows';
import { useDashboard, useMembers } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { palette } from '@/theme/palette';
import { cn } from '@/lib/utils';

type MemberFilter = 'all' | 'paid' | 'due' | 'admins';

const filters: Array<{ label: string; value: MemberFilter }> = [
  { label: 'Everyone', value: 'all' },
  { label: 'Paid', value: 'paid' },
  { label: 'Due', value: 'due' },
  { label: 'Admins', value: 'admins' },
];

const roleWeight: Record<string, number> = { OWNER: 0, ADMIN: 1, MEMBER: 2 };

export default function MembersScreen() {
  const router = useRouter();
  const { can, isAdmin, currency } = useActiveGroup();
  const membersQuery = useMembers();
  const dashboardQuery = useDashboard();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MemberFilter>('all');
  const [refreshing, setRefreshing] = useState(false);

  const members = membersQuery.data ?? [];
  const dashboard = dashboardQuery.data;
  const activePeriod = dashboard?.activePeriod;
  const stats = activePeriod?.stats;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return [...members]
      .filter((member) => {
        if (filter === 'paid' && member.stats.status !== 'PAID') return false;
        if (filter === 'due' && member.stats.status === 'PAID') return false;
        if (filter === 'admins' && member.effectiveRole === 'MEMBER') return false;
        if (!needle) return true;
        return (
          member.name.toLowerCase().includes(needle) ||
          member.username.toLowerCase().includes(needle) ||
          (member.nickname ?? '').toLowerCase().includes(needle) ||
          member.email.toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => {
        const roleDifference = (roleWeight[a.effectiveRole] ?? 3) - (roleWeight[b.effectiveRole] ?? 3);
        if (roleDifference !== 0) return roleDifference;
        if (a.status === 'SUSPENDED' && b.status !== 'SUSPENDED') return 1;
        if (b.status === 'SUSPENDED' && a.status !== 'SUSPENDED') return -1;
        return a.name.localeCompare(b.name);
      });
  }, [filter, members, search]);

  const counts = useMemo(() => {
    const paid = members.filter((member) => member.stats.status === 'PAID').length;
    const partial = members.filter((member) => member.stats.status === 'PARTIAL').length;
    const pending = members.filter(
      (member) => member.stats.status === 'UNPAID' || member.stats.status === 'OVERDUE',
    ).length;
    return { paid, partial, pending };
  }, [members]);

  const progress =
    stats && stats.expectedTotalMinor > 0
      ? stats.collectedTotalMinor / stats.expectedTotalMinor
      : 0;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([membersQuery.refetch(), dashboardQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const renderHeader = (
    <View>
      <View className="flex-row items-start justify-between px-5 pt-2">
        <View>
          <AppText variant="caption" tone="primary" className="font-sans-bold uppercase tracking-[0.8px] text-[10px]">
            Your hostel family
          </AppText>
          <AppText variant="display" className="mt-1">
            Members
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            {members.length} people · {isAdmin ? 'you manage this hostel' : 'everyone has a fair share'}
          </AppText>
        </View>
        {can('inviteMembers') ? (
          <IconButton
            name="person-add-outline"
            variant="primary"
            onPress={() => router.push('/invitations')}
          />
        ) : null}
      </View>

      <View className="mt-5 px-5">
        <Input
          placeholder="Search name, username or email"
          autoCapitalize="none"
          autoCorrect={false}
          value={search}
          onChangeText={setSearch}
          leftIcon={<Ionicons name="search-outline" size={18} color={palette.inkFaint} />}
          rightElement={
            search ? (
              <Pressable onPress={() => setSearch('')} className="h-8 w-8 items-center justify-center active:opacity-60">
                <Ionicons name="close-circle" size={17} color={palette.inkFaint} />
              </Pressable>
            ) : undefined
          }
        />
      </View>

      <View className="mt-3 flex-row gap-2 px-5">
        {filters.map((option) => {
          const active = filter === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => setFilter(option.value)}
              className={cn(
                'flex-1 items-center rounded-full border py-2 active:opacity-70',
                active ? 'border-primary bg-primary-pale' : 'border-line bg-white',
              )}
            >
              <AppText
                variant="captionStrong"
                tone={active ? 'primary' : 'muted'}
                className="text-[11px]"
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View className="mt-4 px-5">
        <Card className="p-4">
          <View className="flex-row items-start justify-between">
            <View className="flex-1">
              <AppText variant="captionStrong" tone="muted">
                {activePeriod ? activePeriod.title : 'Contribution health'}
              </AppText>
              <AppText variant="heading" className="mt-1 text-[20px]">
                {formatMoney(stats?.collectedTotalMinor ?? 0, currency)}
                <AppText variant="caption" tone="faint">
                  {' '}
                  of {formatMoney(stats?.expectedTotalMinor ?? 0, currency)}
                </AppText>
              </AppText>
            </View>
            {activePeriod ? (
              <Badge
                label={activePeriod.status === 'OPEN' ? 'Collecting' : 'Closed'}
                tone={activePeriod.status === 'OPEN' ? 'primary' : 'neutral'}
              />
            ) : null}
          </View>
          <ProgressBar value={progress} height={7} className="mt-3.5" />
          <View className="mt-3 flex-row items-center gap-4">
            <View className="flex-1 flex-row items-center gap-1.5">
              <View className="h-2 w-2 rounded-full bg-success" />
              <AppText variant="caption" tone="muted">
                {counts.paid} paid
              </AppText>
            </View>
            <View className="flex-1 flex-row items-center gap-1.5">
              <View className="h-2 w-2 rounded-full bg-warning" />
              <AppText variant="caption" tone="muted">
                {counts.partial} partial
              </AppText>
            </View>
            <View className="flex-1 flex-row items-center gap-1.5">
              <View className="h-2 w-2 rounded-full bg-danger" />
              <AppText variant="caption" tone="muted">
                {counts.pending} pending
              </AppText>
            </View>
          </View>
        </Card>
      </View>

      {isAdmin && (dashboard?.pendingPaymentRequests ?? 0) > 0 ? (
        <Pressable
          onPress={() => router.push('/payment-requests')}
          className="mx-5 mt-3 flex-row items-center gap-2.5 rounded-[18px] border border-warning/20 bg-warning-soft/50 px-4 py-3 active:opacity-70"
        >
          <Ionicons name="hourglass-outline" size={17} color={palette.warningDark} />
          <AppText variant="captionStrong" className="flex-1 text-[11px]">
            {dashboard?.pendingPaymentRequests} payment proof
            {dashboard?.pendingPaymentRequests === 1 ? '' : 's'} need your review
          </AppText>
          <Ionicons name="chevron-forward" size={15} color={palette.warningDark} />
        </Pressable>
      ) : null}

      <View className="mb-2 mt-5 flex-row items-center justify-between px-5">
        <AppText variant="captionStrong" tone="muted" className="text-[11px]">
          {filtered.length} member{filtered.length === 1 ? '' : 's'}
        </AppText>
        {isAdmin ? (
          <Pressable onPress={() => router.push('/invitations')} className="flex-row items-center gap-1 active:opacity-60">
            <Ionicons name="link-outline" size={12} color={palette.primary} />
            <AppText variant="captionStrong" tone="primary" className="text-[10px]">
              Invites
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  if (membersQuery.isLoading) {
    return (
      <Screen scroll bottomPadding={128}>
        {renderHeader}
        <ScreenSkeleton rows={4} />
      </Screen>
    );
  }

  if (membersQuery.isError) {
    return (
      <Screen scroll bottomPadding={128}>
        {renderHeader}
        <View className="mt-4 px-5">
          <ErrorState
            message={
              membersQuery.error instanceof Error
                ? membersQuery.error.message
                : 'The member list could not be loaded.'
            }
            onRetry={() => void membersQuery.refetch()}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={renderHeader}
        contentContainerStyle={{ paddingBottom: 132 }}
        refreshControl={refreshControlProps(refreshing, () => void refresh())}
        ItemSeparatorComponent={() => <View className="h-2" />}
        renderItem={({ item }) => (
          <View className="px-5">
            <View className="rounded-[22px] border border-line/70 bg-white px-4">
              <MemberRow
                member={item}
                currency={currency}
                onPress={() => router.push(`/member/${item.userId}`)}
              />
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View className="px-5 pt-2">
            <EmptyState
              icon="people-outline"
              title="No members match"
              message={
                search || filter !== 'all'
                  ? 'Try clearing the search or choosing another filter.'
                  : 'Invite your flatmates to start sharing the hostel wallet.'
              }
              actionLabel={search || filter !== 'all' ? 'Clear filters' : undefined}
              onAction={() => {
                setSearch('');
                setFilter('all');
              }}
            />
          </View>
        }
        ListFooterComponent={
          filtered.length > 0 ? (
            <View className="items-center px-5 pt-4">
              <AppText variant="caption" tone="faint" className="text-center text-[10px]">
                Member totals include every posted contribution in the active collection.
              </AppText>
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}
