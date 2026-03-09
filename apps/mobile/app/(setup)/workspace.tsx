import { useEffect, useRef } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/ui/text';
import { Screen } from '@/components/ui/layout';
import { InfoBanner } from '@/components/ui/misc';
import { useAuthStore } from '@/store/auth';
import { usePreferencesStore } from '@/store/preferences';
import { useWorkspaceStore } from '@/store/workspace';
import { palette } from '@/theme/palette';
import logo from '../../assets/logo-mark.png';

function SetupCard({
  icon,
  title,
  description,
  onPress,
  dark = false,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  description: string;
  onPress: () => void;
  dark?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`rounded-[26px] p-5 active:opacity-80 ${dark ? 'bg-ink' : 'border border-line bg-white'}`}
      style={
        dark
          ? { shadowColor: '#15132B', shadowOpacity: 0.18, shadowRadius: 18, elevation: 5 }
          : { shadowColor: '#2F2360', shadowOpacity: 0.06, shadowRadius: 18, elevation: 2 }
      }
    >
      <View className={`mb-6 h-12 w-12 items-center justify-center rounded-[16px] ${dark ? 'bg-white/10' : 'bg-primary-pale'}`}>
        <Ionicons name={icon} size={23} color={dark ? '#CFC5FF' : palette.primary} />
      </View>
      <AppText variant="heading" tone={dark ? 'white' : 'default'}>
        {title}
      </AppText>
      <AppText variant="caption" tone={dark ? 'inherit' : 'muted'} className={dark ? 'mt-1.5 text-white/55' : 'mt-1.5'}>
        {description}
      </AppText>
      <View className="mt-5 flex-row items-center gap-1">
        <AppText variant="captionStrong" tone={dark ? 'white' : 'primary'}>
          Get started
        </AppText>
        <Ionicons name="arrow-forward" size={14} color={dark ? '#FFFFFF' : palette.primary} />
      </View>
    </Pressable>
  );
}

export default function WorkspaceSetupScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const pendingInviteCode = usePreferencesStore((state) => state.pendingInviteCode);
  const groups = useWorkspaceStore((state) => state.groups);
  const redirected = useRef(false);

  useEffect(() => {
    if (!pendingInviteCode || redirected.current || groups.length > 0) return;
    redirected.current = true;
    const timer = setTimeout(() => {
      router.push({
        pathname: '/join-hostel',
        params: { code: pendingInviteCode },
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [groups.length, pendingInviteCode, router]);

  return (
    <Screen scroll contentContainerClassName="px-6 pb-10">
      <View className="flex-row items-center justify-between pt-2">
        <View className="flex-row items-center gap-2">
          <Image source={logo} style={{ width: 32, height: 32 }} contentFit="contain" />
          <AppText variant="subtitle">HostelMate</AppText>
        </View>
        <Pressable onPress={() => void signOut()} className="rounded-full bg-white px-4 py-2 active:opacity-60">
          <AppText variant="captionStrong" tone="muted">Sign out</AppText>
        </Pressable>
      </View>

      <View className="mt-10">
        <AppText variant="label" tone="primary">
          Welcome, {user?.name?.split(' ')[0] ?? 'there'}
        </AppText>
        <AppText variant="display" className="mt-2">
          Where are you living?
        </AppText>
        <AppText variant="body" tone="muted" className="mt-2 max-w-[320px]">
          Create a private workspace for your hostel or join one with an invite from your flatmates.
        </AppText>
      </View>

      {pendingInviteCode ? (
        <InfoBanner
          className="mt-6"
          tone="primary"
          icon="mail-unread-outline"
          title="You have an invitation"
          message={`Invite ${pendingInviteCode} is ready. Continue to preview your new hostel.`}
        />
      ) : null}

      <View className="mt-7 gap-3.5">
        <SetupCard
          icon="add-circle-outline"
          title="Create a hostel"
          description="Set up your shared wallet, invite flatmates and become the owner."
          dark
          onPress={() => router.push('/(setup)/create')}
        />
        <SetupCard
          icon="enter-outline"
          title="Join with an invite"
          description="Already have a code or invite link from your hostel admin? Join in seconds."
          onPress={() => router.push('/(setup)/join')}
        />
      </View>

      <View className="mt-8">
        <View className="flex-row items-center gap-2">
          <Ionicons name="shield-checkmark-outline" size={16} color={palette.success} />
          <AppText variant="captionStrong" tone="success">
            Private by design
          </AppText>
        </View>
        <AppText variant="caption" tone="muted" className="mt-1.5 max-w-[325px] leading-[19px]">
          Every hostel is an isolated workspace. Other hostels can never see your members, wallet or
          transactions.
        </AppText>
      </View>
    </Screen>
  );
}
