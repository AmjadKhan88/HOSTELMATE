import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/misc';
import { usePreferencesStore } from '@/store/preferences';
import { palette } from '@/theme/palette';
import logo from '../../assets/logo-mark.png';

const slides = [
  {
    eyebrow: 'ONE SHARED WALLET',
    title: 'Your hostel money, finally in one place.',
    description:
      'Collect contributions, pay for hostel expenses and always know the exact balance — without spreadsheets or group-chat maths.',
    icon: 'wallet-outline' as const,
    accent: '#6C4EF6',
  },
  {
    eyebrow: 'A LEDGER YOU CAN TRUST',
    title: 'Every rupee has a receipt and a reason.',
    description:
      'Each contribution and expense is recorded as a permanent ledger entry. Reverse mistakes transparently instead of deleting history.',
    icon: 'receipt-outline' as const,
    accent: '#12B981',
  },
  {
    eyebrow: 'BUILT FOR SHARED LIVING',
    title: 'Invite flatmates. Share the load fairly.',
    description:
      'Members see what they paid and what remains. Admins record money, and the owner keeps full control of the hostel.',
    icon: 'shield-checkmark-outline' as const,
    accent: '#F59E0B',
  },
];

function WalletArt() {
  return (
    <View className="h-[220px] w-full items-center justify-center">
      <View className="absolute h-40 w-40 rounded-full bg-primary/10" />
      <View className="absolute right-8 top-2 h-12 w-12 items-center justify-center rounded-2xl bg-white" style={{ transform: [{ rotate: '10deg' }] }}>
        <Ionicons name="trending-up" size={22} color={palette.success} />
      </View>
      <View className="absolute left-5 bottom-5 h-11 w-11 items-center justify-center rounded-2xl bg-white" style={{ transform: [{ rotate: '-8deg' }] }}>
        <Ionicons name="lock-closed" size={19} color={palette.primary} />
      </View>
      <View className="w-[250px] overflow-hidden rounded-[26px] p-5" style={{ backgroundColor: palette.ink }}>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="h-8 w-8 items-center justify-center rounded-full bg-white/10">
              <Ionicons name="wallet" size={15} color="#C7BCFF" />
            </View>
            <View>
              <View className="h-2 w-16 rounded-full bg-white/25" />
              <View className="mt-1 h-1.5 w-11 rounded-full bg-white/10" />
            </View>
          </View>
          <Ionicons name="ellipsis-horizontal" size={17} color="#FFFFFF80" />
        </View>
        <View className="mt-6 h-7 w-32 rounded-lg bg-white/90" />
        <View className="mt-2 h-2 w-24 rounded-full bg-white/15" />
        <View className="mt-5 flex-row gap-2">
          <View className="flex-1 rounded-xl bg-white/[0.08] p-2.5">
            <View className="h-1.5 w-10 rounded-full bg-white/20" />
            <View className="mt-2 h-2.5 w-14 rounded-full bg-success/70" />
          </View>
          <View className="flex-1 rounded-xl bg-white/[0.08] p-2.5">
            <View className="h-1.5 w-10 rounded-full bg-white/20" />
            <View className="mt-2 h-2.5 w-12 rounded-full bg-danger/70" />
          </View>
        </View>
      </View>
    </View>
  );
}

function LedgerArt() {
  return (
    <View className="h-[220px] w-full items-center justify-center">
      <View className="absolute h-44 w-44 rounded-full bg-success/10" />
      <View className="absolute right-4 top-1 flex-row items-center gap-1 rounded-full bg-white px-3 py-2">
        <Ionicons name="notifications" size={14} color={palette.primary} />
        <View className="h-1.5 w-8 rounded-full bg-primary-pale" />
      </View>
      <View className="w-[260px] rounded-[26px] bg-white p-4" style={{ shadowColor: '#2F2360', shadowOpacity: 0.1, shadowRadius: 20, elevation: 4 }}>
        <View className="flex-row items-center justify-between">
          <View>
            <View className="h-2.5 w-24 rounded-full bg-line" />
            <View className="mt-2 h-1.5 w-16 rounded-full bg-line/70" />
          </View>
          <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-pale">
            <Ionicons name="document-text" size={16} color={palette.primary} />
          </View>
        </View>
        {[
          { icon: 'arrow-down' as const, label: 'Contribution', color: palette.success, bg: palette.successSoft, width: 'w-20' },
          { icon: 'arrow-up' as const, label: 'Expense', color: palette.danger, bg: palette.dangerSoft, width: 'w-16' },
          { icon: 'return-down-back' as const, label: 'Reversal', color: palette.warning, bg: palette.warningSoft, width: 'w-14' },
        ].map((row) => (
          <View key={row.label} className="mt-3 flex-row items-center gap-2.5">
            <View className="h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: row.bg }}>
              <Ionicons name={row.icon} size={15} color={row.color} />
            </View>
            <View className="flex-1">
              <AppText variant="captionStrong" className="text-[11px]">{row.label}</AppText>
              <View className="mt-1 h-1.5 w-20 rounded-full bg-line" />
            </View>
            <View className={`h-2.5 ${row.width} rounded-full bg-line`} />
          </View>
        ))}
      </View>
    </View>
  );
}

function TrustArt() {
  return (
    <View className="h-[220px] w-full items-center justify-center">
      <View className="absolute h-44 w-44 rounded-full bg-warning/10" />
      <View className="absolute left-4 top-5 h-14 w-14 items-center justify-center rounded-2xl bg-white" style={{ transform: [{ rotate: '-7deg' }] }}>
        <Ionicons name="people" size={24} color={palette.primary} />
      </View>
      <View className="absolute right-2 bottom-6 h-14 w-14 items-center justify-center rounded-2xl bg-white" style={{ transform: [{ rotate: '8deg' }] }}>
        <Ionicons name="checkmark-done" size={24} color={palette.success} />
      </View>
      <View className="w-[262px] rounded-[28px] bg-white p-5" style={{ shadowColor: '#2F2360', shadowOpacity: 0.1, shadowRadius: 20, elevation: 4 }}>
        <View className="items-center">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-primary-pale">
            <Ionicons name="shield-checkmark" size={27} color={palette.primary} />
          </View>
          <View className="mt-3 h-2.5 w-28 rounded-full bg-line" />
          <View className="mt-2 h-1.5 w-20 rounded-full bg-line/70" />
        </View>
        <View className="mt-5 flex-row items-center justify-center">
          <View className="flex-row items-center">
            <Avatar name="Hamza Tariq" size={40} ring />
            <Avatar name="Zainab Ali" size={40} ring className="-ml-2.5" />
            <Avatar name="Usman Malik" size={40} ring className="-ml-2.5" />
            <View className="-ml-2.5 h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-primary-pale">
              <AppText variant="captionStrong" tone="primary" className="text-[10px]">+3</AppText>
            </View>
          </View>
        </View>
        <View className="mt-4 flex-row justify-center gap-2">
          <View className="rounded-full bg-ink px-3 py-1.5">
            <AppText variant="captionStrong" tone="white" className="text-[9px]">Owner</AppText>
          </View>
          <View className="rounded-full bg-primary-pale px-3 py-1.5">
            <AppText variant="captionStrong" tone="primary" className="text-[9px]">Admin</AppText>
          </View>
          <View className="rounded-full bg-lilac px-3 py-1.5">
            <AppText variant="captionStrong" tone="muted" className="text-[9px]">Member</AppText>
          </View>
        </View>
      </View>
    </View>
  );
}

const artwork = [WalletArt, LedgerArt, TrustArt];

export default function OnboardingScreen() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const markOnboarded = usePreferencesStore((state) => state.markOnboarded);
  const opacity = useRef(new Animated.Value(1)).current;
  const slide = slides[index]!;
  const Art = artwork[index]!;

  useEffect(() => {
    opacity.setValue(0);
    Animated.timing(opacity, {
      toValue: 1,
      duration: 330,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [index, opacity]);

  const finish = async (destination: '/(auth)/register' | '/(auth)/login') => {
    await markOnboarded();
    router.replace(destination);
  };

  const next = () => {
    if (index === slides.length - 1) {
      void finish('/(auth)/register');
      return;
    }
    setIndex((value) => value + 1);
  };

  return (
    <LinearGradient colors={['#F2ECFF', '#FAF8FF', '#FFFFFF']} className="flex-1">
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={['top', 'bottom']}>
        <View className="flex-row items-center justify-between px-6 pt-2">
          <View className="flex-row items-center gap-2">
            <Image source={logo} style={{ width: 30, height: 30 }} contentFit="contain" />
            <AppText variant="subtitle" className="tracking-[-0.3px]">HostelMate</AppText>
          </View>
          <Pressable onPress={() => void finish('/(auth)/login')} className="rounded-full bg-white/70 px-4 py-2 active:opacity-60">
            <AppText variant="captionStrong" tone="muted">Skip</AppText>
          </Pressable>
        </View>

        <View className="flex-1 justify-center px-6">
          <Animated.View style={{ opacity }}>
            <Art />
            <View className="mt-3 items-center">
              <View className="flex-row items-center gap-1.5 rounded-full bg-white px-3 py-1.5">
                <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: slide.accent }} />
                <AppText variant="label" tone="muted" className="text-[9px] tracking-[0.8px]">
                  {slide.eyebrow}
                </AppText>
              </View>
              <AppText variant="display" align="center" className="mt-4 max-w-[335px]">
                {slide.title}
              </AppText>
              <AppText variant="body" tone="muted" align="center" className="mt-3 max-w-[320px] leading-[22px]">
                {slide.description}
              </AppText>
            </View>
          </Animated.View>
        </View>

        <View className="px-6 pb-3">
          <View className="mb-5 flex-row justify-center gap-2">
            {slides.map((item, dotIndex) => (
              <Pressable
                key={item.eyebrow}
                onPress={() => setIndex(dotIndex)}
                className={`h-2 rounded-full ${dotIndex === index ? 'w-7 bg-primary' : 'w-2 bg-primary-pale'}`}
              />
            ))}
          </View>
          <Button
            title={index === slides.length - 1 ? 'Create my hostel' : 'Continue'}
            size="lg"
            onPress={next}
            rightIcon={<Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
          />
          <View className="mt-4 flex-row items-center justify-center gap-1">
            <AppText variant="caption" tone="muted">Already have an account?</AppText>
            <Pressable onPress={() => void finish('/(auth)/login')} className="py-1 active:opacity-60">
              <AppText variant="captionStrong" tone="primary">Sign in</AppText>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}
