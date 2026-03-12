import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import type { MemberDTO } from '@hostelmate/shared';
import { formatDateShort } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Avatar, Badge, Card, ConfirmSheet, ListRow, toast } from '@/components/ui/misc';
import { refreshControlProps, Screen, SectionHeader } from '@/components/ui/layout';
import { useDashboard, useUnreadCount } from '@/hooks/queries';
import { useActiveGroup } from '@/hooks/useGroup';
import { useAuthStore } from '@/store/auth';
import { usePreferencesStore } from '@/store/preferences';
import { palette } from '@/theme/palette';

function SettingsSection({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <View className={className}>
      <AppText variant="captionStrong" tone="faint" className="mb-2 ml-1 text-[10px] uppercase tracking-[0.7px]">
        {title}
      </AppText>
      <View className="overflow-hidden rounded-[22px] border border-line/70 bg-white px-4">
        {children}
      </View>
    </View>
  );
}

function RowDivider() {
  return <View className="ml-[52px] h-px bg-line/80" />;
}

function roleBadge(role: 'OWNER' | 'ADMIN' | 'MEMBER'): { label: string; tone: 'dark' | 'primary' | 'neutral' } {
  if (role === 'OWNER') return { label: 'Owner', tone: 'dark' };
  if (role === 'ADMIN') return { label: 'Admin', tone: 'primary' };
  return { label: 'Member', tone: 'neutral' };
}

export default function SettingsScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const { group, membership, can, isAdmin, isOwner } = useActiveGroup();
  const dashboardQuery = useDashboard();
  const unreadQuery = useUnreadCount();
  const pendingInvite = usePreferencesStore((state) => state.pendingInviteCode);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const dashboard = dashboardQuery.data;
  const role = membership?.effectiveRole ?? 'MEMBER';
  const roleMeta = roleBadge(role);
  const unread = unreadQuery.data?.unread ?? 0;
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([dashboardQuery.refetch(), unreadQuery.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  const doSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      setSignOutOpen(false);
      toast.success('You are signed out.');
      router.replace('/(auth)/login');
    } catch {
      toast.error('Could not sign out cleanly. Please try again.');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <Screen
      scroll
      bottomPadding={128}
      refreshControl={refreshControlProps(refreshing, () => void refresh())}
    >
      <View className="px-5 pt-2">
        <AppText variant="caption" tone="primary" className="font-sans-bold uppercase tracking-[0.8px] text-[10px]">
          Your space
        </AppText>
        <AppText variant="display" className="mt-1">
          Settings
        </AppText>
        <AppText variant="caption" tone="muted" className="mt-1">
          Account, hostel and wallet controls in one place.
        </AppText>
      </View>

      <View className="mt-5 px-5">
        <Pressable
          onPress={() => router.push('/profile')}
          className="flex-row items-center gap-3 rounded-[24px] border border-line/70 bg-white p-4 active:opacity-70"
        >
          <Avatar name={user?.name} uri={user?.avatarUrl} size={58} />
          <View className="flex-1">
            <AppText variant="heading" numberOfLines={1}>
              {user?.name ?? 'Your profile'}
            </AppText>
            <AppText variant="caption" tone="muted" numberOfLines={1} className="mt-0.5">
              {user?.email}
            </AppText>
            <View className="mt-1.5 flex-row items-center gap-1.5">
              <Badge label={roleMeta.label} tone={roleMeta.tone} className="px-2 py-0.5" />
              <AppText variant="caption" tone="faint" className="text-[10px]">
                @{user?.username}
              </AppText>
            </View>
          </View>
          <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-pale">
            <Ionicons name="create-outline" size={17} color={palette.primary} />
          </View>
        </Pressable>
      </View>

      <View className="mt-3 px-5">
        <Pressable onPress={() => router.push('/group-switcher')} className="overflow-hidden rounded-[26px]">
          <LinearGradient
            colors={['#1D1740', '#32226F', '#5C3DD8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            className="p-5"
          >
            <View className="flex-row items-center gap-3">
              <Avatar name={group?.name} uri={group?.avatarUrl} size={50} rounded ring />
              <View className="flex-1">
                <AppText variant="caption" className="text-[10px] text-white/55">
                  Active hostel
                </AppText>
                <AppText variant="heading" tone="white" numberOfLines={1}>
                  {group?.name ?? 'Your hostel'}
                </AppText>
                <AppText variant="caption" className="mt-0.5 text-white/60">
                  {dashboard?.memberCount ?? 0} members · {group?.currency ?? 'PKR'}
                </AppText>
              </View>
              <View className="rounded-full bg-white/10 px-3 py-2">
                <AppText variant="captionStrong" tone="white" className="text-[10px]">
                  Switch
                </AppText>
              </View>
            </View>
            <View className="mt-4 flex-row items-center gap-2 border-t border-white/10 pt-3.5">
              <Ionicons name="shield-checkmark-outline" size={14} color="#A99BFF" />
              <AppText variant="caption" className="text-[10px] text-white/60">
                Since {formatDateShort(membership?.joinedAt)}
              </AppText>
              <View className="h-1 w-1 rounded-full bg-white/30" />
              <AppText variant="caption" className="text-[10px] text-white/60">
                Private to this hostel
              </AppText>
            </View>
          </LinearGradient>
        </Pressable>
      </View>

      {pendingInvite ? (
        <Pressable
          onPress={() => router.push({ pathname: '/join-hostel', params: { code: pendingInvite } })}
          className="mx-5 mt-3 flex-row items-center gap-2.5 rounded-[18px] border border-primary/15 bg-primary-wash px-4 py-3 active:opacity-70"
        >
          <Ionicons name="mail-unread-outline" size={18} color={palette.primary} />
          <View className="flex-1">
            <AppText variant="captionStrong" tone="primary" className="text-[11px]">
              You have a hostel invitation
            </AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5 text-[10px]">
              Tap to preview invite {pendingInvite}.
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={15} color={palette.primary} />
        </Pressable>
      ) : null}

      <View className="mt-6 px-5">
        <SectionHeader title="Hostel management" />
        <View className="mt-3">
          <SettingsSection title="People & access">
            <ListRow
              icon="people-outline"
              title="Members"
              subtitle="Roles, shares and payment progress"
              onPress={() => router.navigate('/members')}
              className="py-3.5"
            />
            <RowDivider />
            {can('inviteMembers') ? (
              <>
                <ListRow
                  icon="link-outline"
                  title="Invites & QR code"
                  subtitle="Bring flatmates into the hostel"
                  onPress={() => router.push('/invitations')}
                  className="py-3.5"
                />
                <RowDivider />
              </>
            ) : null}
            {isOwner ? (
              <>
                <ListRow
                  icon="shield-half-outline"
                  title="Admins & ownership"
                  subtitle="Appoint admins, transfer ownership"
                  onPress={() => router.push('/admins')}
                  className="py-3.5"
                />
                <RowDivider />
                <ListRow
                  icon="document-text-outline"
                  title="Audit history"
                  subtitle="Every sensitive action, permanently logged"
                  onPress={() => router.push('/audit-logs')}
                  className="py-3.5"
                />
                <RowDivider />
              </>
            ) : null}
            <ListRow
              icon="settings-outline"
              title="Hostel settings"
              subtitle={
                can('manageGroupSettings')
                  ? 'Currency, contribution rules, notifications'
                  : 'View your hostel configuration'
              }
              onPress={() => router.push('/group-settings')}
              className="py-3.5"
            />
            {can('manageCategories') ? (
              <>
                <RowDivider />
                <ListRow
                  icon="pricetags-outline"
                  title="Expense categories"
                  subtitle="Keep hostel spending organised"
                  onPress={() => router.push('/categories')}
                  className="py-3.5"
                />
              </>
            ) : null}
            <RowDivider />
            <ListRow
              icon="enter-outline"
              title="Join another hostel"
              subtitle="Use a new invite code or QR"
              onPress={() => router.push('/join-hostel')}
              className="py-3.5"
            />
          </SettingsSection>
        </View>
      </View>

      <View className="mt-6 px-5">
        <SectionHeader title="Money & reports" />
        <View className="mt-3">
          <SettingsSection title="Wallet operations">
            <ListRow
              icon="receipt-outline"
              title="Transactions"
              subtitle="Search the permanent ledger"
              onPress={() => router.navigate('/transactions')}
              className="py-3.5"
            />
            <RowDivider />
            <ListRow
              icon="bar-chart-outline"
              title="Reports & exports"
              subtitle="Monthly insights, CSV, XLSX and PDF"
              onPress={() => router.push('/reports')}
              className="py-3.5"
            />
            <RowDivider />
            <ListRow
              icon="calendar-outline"
              title="Contribution periods"
              subtitle="Open, close and review collections"
              onPress={() => router.push('/periods')}
              className="py-3.5"
            />
            <RowDivider />
            <ListRow
              icon="hourglass-outline"
              title="Payment requests"
              subtitle={
                isAdmin ? 'Review member payment proofs' : 'Track your submitted payments'
              }
              onPress={() => router.push('/payment-requests')}
              className="py-3.5"
              right={
                dashboard?.pendingPaymentRequests && isAdmin ? (
                  <Badge label={String(dashboard.pendingPaymentRequests)} tone="warning" />
                ) : undefined
              }
            />
          </SettingsSection>
        </View>
      </View>

      <View className="mt-6 px-5">
        <SectionHeader title="Account & security" />
        <View className="mt-3">
          <SettingsSection title="Personal">
            <ListRow
              icon="person-outline"
              title="Profile details"
              subtitle="Name, phone and avatar"
              onPress={() => router.push('/profile')}
              className="py-3.5"
            />
            <RowDivider />
            <ListRow
              icon="notifications-outline"
              title="Notifications"
              subtitle={unread > 0 ? `${unread} unread updates` : 'You are all caught up'}
              onPress={() => router.push('/notifications')}
              right={unread > 0 ? <Badge label={String(unread)} tone="danger" /> : undefined}
              className="py-3.5"
            />
            <RowDivider />
            <ListRow
              icon="key-outline"
              title="Change password"
              subtitle="Keep your account protected"
              onPress={() => router.push('/change-password')}
              className="py-3.5"
            />
            <RowDivider />
            <ListRow
              icon="phone-portrait-outline"
              title="Active devices"
              subtitle="Review and revoke signed-in sessions"
              onPress={() => router.push('/sessions')}
              className="py-3.5"
            />
          </SettingsSection>
        </View>
      </View>

      <View className="mt-6 px-5">
        <SectionHeader title="About" />
        <View className="mt-3">
          <SettingsSection title="HostelMate">
            <ListRow
              icon="information-circle-outline"
              title="Version"
              subtitle={`HostelMate ${version}`}
              showChevron={false}
              className="py-3.5"
              right={
                <Badge
                  label="Production"
                  tone="success"
                  className="px-2 py-0.5"
                />
              }
            />
            <RowDivider />
            <ListRow
              icon="lock-closed-outline"
              title="Privacy"
              subtitle="Your hostel data is isolated and never shared"
              showChevron={false}
              className="py-3.5"
            />
            <RowDivider />
            <ListRow
              icon="shield-checkmark-outline"
              title="Financial integrity"
              subtitle="Append-only ledger · duplicate payment protection"
              showChevron={false}
              className="py-3.5"
            />
          </SettingsSection>
        </View>
      </View>

      <View className="mt-6 px-5">
        <SettingsSection title="Session">
          <ListRow
            icon="log-out-outline"
            title="Sign out"
            subtitle="Your data stays safe on this device's account"
            danger
            showChevron={false}
            onPress={() => setSignOutOpen(true)}
            className="py-3.5"
          />
        </SettingsSection>
      </View>

      <View className="mt-7 items-center pb-2">
        <View className="flex-row items-center gap-1.5">
          <Ionicons name="heart" size={11} color={palette.primary} />
          <AppText variant="caption" tone="faint" className="text-[10px]">
            Built for shared living
          </AppText>
        </View>
        <AppText variant="caption" tone="faint" className="mt-1 text-[9px]">
          HostelMate v{version}
        </AppText>
      </View>

      <ConfirmSheet
        visible={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        onConfirm={() => void doSignOut()}
        title="Sign out of HostelMate?"
        message="You can sign back in any time. Your hostel records and wallet stay exactly as they are."
        confirmLabel="Sign out"
        loading={signingOut}
        tone="danger"
      />
    </Screen>
  );
}
