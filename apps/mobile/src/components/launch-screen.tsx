import { useEffect, useRef } from 'react';
import { Animated, Platform, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { AppText } from '@/components/ui/text';
import logo from '../../assets/logo-mark.png';

export function LaunchScreen({ message = 'Preparing your hostel wallet…' }: { message?: string }) {
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        damping: 12,
        stiffness: 120,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 450,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [opacity, scale]);

  return (
    <LinearGradient
      colors={['#171233', '#2A1A66', '#5B3BDB']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      className="flex-1 items-center justify-center overflow-hidden px-8"
    >
      <StatusBar style="light" />
      <View className="absolute -right-24 -top-20 h-72 w-72 rounded-full bg-white/[0.05]" />
      <View className="absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-primary-soft/20" />
      <View className="absolute right-16 top-1/3 h-20 w-20 rounded-full border border-white/10" />
      <View className="absolute bottom-24 right-10 h-10 w-10 rounded-full bg-success/40" />

      <Animated.View style={{ transform: [{ scale }], opacity }} className="items-center">
        <View className="rounded-[30px] bg-white/10 p-3">
          <Image source={logo} style={{ width: 92, height: 92 }} contentFit="contain" />
        </View>
        <AppText variant="hero" tone="white" className="mt-7 text-[38px] tracking-[-1.2px]">
          HostelMate
        </AppText>
        <AppText variant="body" className="mt-2 text-center text-white/60">
          Shared expenses. One trusted wallet.
        </AppText>
      </Animated.View>

      <View className="absolute bottom-16 items-center">
        <View className="flex-row gap-1.5">
          {[0, 1, 2].map((index) => (
            <Animated.View
              key={index}
              className="h-1.5 w-1.5 rounded-full bg-white/70"
              style={{
                opacity: opacity.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.35, index === 1 ? 1 : 0.55],
                }),
              }}
            />
          ))}
        </View>
        <AppText variant="caption" className="mt-4 text-white/50">
          {message}
        </AppText>
      </View>
    </LinearGradient>
  );
}
