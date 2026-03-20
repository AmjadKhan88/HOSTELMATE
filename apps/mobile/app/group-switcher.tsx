import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { formatDateShort } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { IconButton } from '@/components/ui/button';
import { Avatar, Badge, toast } from '@/components/ui/misc';
import { Screen } from '@/components/ui/layout';
import { useWorkspaceStore } from '@/store/workspace';
import { palette } from '@/theme/palette';

function roleLabel(role: 'OWNER' | 'ADMIN' | 'MEMBER') {
  if (role === 'OWNER') return { label: 'Owner', tone: 'dark' as const };
  if (role === 'ADMIN') return { label: 'Admin', tone: 'primary' as const };
  return { label: 'Member', tone: 'neutral' as const };
}

export default function GroupSwitcherScreen() {
  const router = useRouter();
  const groups = useWorkspaceStore((state) => state.groups);
  const currentGroupId = useWorkspaceStore((state) => state.currentGroupId);
  const selectGroup = useWorkspaceStore((state) => state.selectGroup);
  const [switching, setSwitching] = useState<string | null>(null);

  const choose = async (groupId: string) => {
    if (groupId === currentGroupId) {
      router.back();
      return;
    }
    setSwitching(groupId);
    try {
      await selectGroup(groupId);
      toast.success('Active hostel switched.');
      router.back();
    } catch {
      toast.error('That hostel could not be opened. Please try again.');
    } finally {
      setSwitching(null);
    }
  };

  return (
    <Screen scroll edges={['top', 'bottom']} contentContainerClassName="px-5 pb-8">
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-4">
          <AppText variant="caption" tone="primary" className="font-sans-bold uppercase tracking-[0.8px] text-[10px]">
            Private workspaces
          </AppText>
          <AppText variant="display" className="mt-1">
            Your hostels
          </AppText>
          <AppText variant="caption" tone="muted" className="mt-1">
            Each hostel has its own wallet, members and ledger.
          </AppText>
        </View>
        <IconButton name="close" variant="white" className="border border-line" onPress={() => router.back()} />
      </View>

      <View className="mt-6 gap-2.5">
        {groups.map((entry) => {
          const active = entry.group.id === currentGroupId;
          const role = roleLabel(entry.membership.effectiveRole);
          const isLoading = switching === entry.group.id;
          return (
            <Pressable
              key={entry.group.id}
              onPress={() => void choose(entry.group.id)}
              disabled={Boolean(switching)}
              className={`rounded-[24px] border p-4 active:opacity-70 ${
                active ? 'border-primary bg-primary-wash' : 'border-line bg-white'
              }`}
            >
              <View className="flex-row items-center gap-3">
                <Avatar name={entry.group.name} uri={entry.group.avatarUrl} size={48} rounded />
                <View className="flex-1">
                  <View className="flex-row items-center gap-2">
                    <AppText variant="subtitle" numberOfLines={1} className="flex-shrink">
                      {entry.group.name}
                    </AppText>
                    <Badge label={role.label} tone={role.tone} className="px-2 py-0.5" />
                  </View>
                  <AppText variant="caption" tone="muted" className="mt-1">
                    {entry.memberCount ?? 0} members · {entry.group.currency} · joined{' '}
                    {formatDateShort(entry.membership.joinedAt)}
                  </AppText>
                </View>
                {isLoading ? (
                  <View className="h-6 w-6 items-center justify-center">
                    <Ionicons name="sync" size={18} color={palette.primary} />
                  </View>
                ) : active ? (
                  <View className="h-7 w-7 items-center justify-center rounded-full bg-primary">
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  </View>
                ) : (
                  <Ionicons name="chevron-forward" size={17} color={palette.inkFaint} />
                )}
              </View>
              <View className="mt-3 flex-row items-center gap-1.5 border-t border-line/70 pt-3">
                <Ionicons name="lock-closed-outline" size={12} color={palette.inkFaint} />
                <AppText variant="caption" tone="faint" className="text-[10px]">
                  Only members of {entry.group.name} can see its records
                </AppText>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View className="mt-5 gap-2.5">
        <Pressable
          onPress={() => router.push('/create')}
          className="flex-row items-center gap-3 rounded-[22px] border border-dashed border-primary/30 bg-primary-wash/60 p-4 active:opacity-70"
        >
          <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-primary-pale">
            <Ionicons name="add" size={22} color={palette.primary} />
          </View>
          <View className="flex-1">
            <AppText variant="bodyStrong" tone="primary">
              Create a new hostel
            </AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5">
              Start a fresh, private wallet for another property.
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={16} color={palette.primary} />
        </Pressable>
        <Pressable
          onPress={() => router.push('/join-hostel')}
          className="flex-row items-center gap-3 rounded-[22px] border border-line bg-white p-4 active:opacity-70"
        >
          <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-lilac">
            <Ionicons name="enter-outline" size={22} color={palette.primary} />
          </View>
          <View className="flex-1">
            <AppText variant="bodyStrong">Join another hostel</AppText>
            <AppText variant="caption" tone="muted" className="mt-0.5">
              Use an invite code, link or QR from an admin.
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={16} color={palette.inkFaint} />
        </Pressable>
      </View>

      <View className="mt-7 flex-row items-center justify-center gap-1.5">
        <Ionicons name="shield-checkmark-outline" size={12} color={palette.inkFaint} />
        <AppText variant="caption" tone="faint" className="text-[10px]">
          Hostels can never access each other's data
        </AppText>
      </View>
    </Screen>
  );
}
