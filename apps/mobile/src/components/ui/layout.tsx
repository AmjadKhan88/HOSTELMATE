import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AppText } from '@/components/ui/text';
import { Button, IconButton } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { palette } from '@/theme/palette';

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  className?: string;
  contentContainerClassName?: string;
  refreshControl?: React.ReactElement<typeof RefreshControl>;
  keyboard?: boolean;
  bottomPadding?: number;
  edges?: Array<'top' | 'bottom' | 'left' | 'right'>;
  showsVerticalScrollIndicator?: boolean;
}

export function Screen({
  children,
  scroll = false,
  className,
  contentContainerClassName,
  refreshControl,
  keyboard = false,
  bottomPadding = 32,
  edges = ['top'],
  showsVerticalScrollIndicator = false,
}: ScreenProps) {
  const content = scroll ? (
    <ScrollView
      className="flex-1"
      contentContainerClassName={cn('grow', contentContainerClassName)}
      contentContainerStyle={{ paddingBottom: bottomPadding }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={showsVerticalScrollIndicator}
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  ) : (
    <View className="flex-1">{children}</View>
  );

  return (
    <SafeAreaView edges={edges} className={cn('flex-1 bg-canvas', className)}>
      {keyboard ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          className="flex-1"
          keyboardVerticalOffset={0}
        >
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}

export function refreshControlProps(
  refreshing: boolean,
  onRefresh: () => void,
): React.ReactElement<typeof RefreshControl> {
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={palette.primary}
      colors={[palette.primary]}
      progressBackgroundColor="#FFFFFF"
    />
  );
}

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  back?: boolean;
  onBack?: () => void;
  className?: string;
  compact?: boolean;
}

export function AppHeader({
  title,
  subtitle,
  right,
  back = true,
  onBack,
  className,
  compact = false,
}: AppHeaderProps) {
  const router = useRouter();

  const handleBack = () => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  return (
    <View className={cn('flex-row items-center gap-3 px-5 pb-3', compact ? 'pt-1' : 'pt-2', className)}>
      {back ? (
        <IconButton name="chevron-back" onPress={handleBack} className="h-10 w-10 bg-white" />
      ) : null}
      <View className="flex-1">
        <AppText variant="heading" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={1} className="mt-0.5">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
  className,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <View className={cn('flex-row items-center justify-between', className)}>
      <AppText variant="heading">{title}</AppText>
      {actionLabel ? (
        <Pressable
          onPress={onAction}
          className="flex-row items-center gap-0.5 rounded-full px-1 py-1 active:opacity-60"
          accessibilityRole="button"
        >
          <AppText variant="captionStrong" tone="primary">
            {actionLabel}
          </AppText>
          <Ionicons name="chevron-forward" size={14} color={palette.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Divider({ className }: { className?: string }) {
  return <View className={cn('h-px w-full bg-line', className)} />;
}

export function EmptyState({
  icon = 'sparkles-outline',
  title,
  message,
  actionLabel,
  onAction,
  className,
}: {
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <View className={cn('items-center justify-center rounded-[26px] bg-white px-8 py-10', className)}>
      <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-primary-pale">
        <Ionicons name={icon} size={28} color={palette.primary} />
      </View>
      <AppText variant="subtitle" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="body" tone="muted" align="center" className="mt-1.5 max-w-[280px]">
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          onPress={onAction}
          size="sm"
          fullWidth={false}
          className="mt-5 px-5"
        />
      ) : null}
    </View>
  );
}

export function LoadingView({
  label = 'Loading…',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <View className={cn('flex-1 items-center justify-center gap-3 py-16', className)}>
      <ActivityIndicator color={palette.primary} size="small" />
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  className,
  compact = false,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}) {
  return (
    <View
      className={cn(
        'items-center justify-center rounded-[26px] border border-danger/10 bg-white px-6',
        compact ? 'py-6' : 'py-10',
        className,
      )}
    >
      <View className="mb-3 h-12 w-12 items-center justify-center rounded-full bg-danger-soft">
        <Ionicons name="cloud-offline-outline" size={23} color={palette.danger} />
      </View>
      <AppText variant="bodyStrong" align="center">
        {title}
      </AppText>
      <AppText variant="caption" tone="muted" align="center" className="mt-1 max-w-[290px]">
        {message}
      </AppText>
      {onRetry ? (
        <Button
          title="Try again"
          variant="secondary"
          size="sm"
          fullWidth={false}
          className="mt-4 px-5"
          onPress={onRetry}
        />
      ) : null}
    </View>
  );
}

export function SkeletonBlock({
  className,
  style,
}: {
  className?: string;
  style?: object;
}) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 750,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[{ opacity }, style]}
      className={cn('rounded-xl bg-primary-pale', className)}
    />
  );
}

export function ScreenSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <View className="gap-3 px-5 pt-3">
      <SkeletonBlock className="h-44 w-full rounded-[28px]" />
      <View className="flex-row gap-3">
        <SkeletonBlock className="h-24 flex-1 rounded-[22px]" />
        <SkeletonBlock className="h-24 flex-1 rounded-[22px]" />
      </View>
      {Array.from({ length: rows }).map((_, index) => (
        <View key={index} className="flex-row items-center gap-3 rounded-[22px] bg-white p-4">
          <SkeletonBlock className="h-11 w-11 rounded-full" />
          <View className="flex-1 gap-2">
            <SkeletonBlock className="h-3.5 w-1/2" />
            <SkeletonBlock className="h-3 w-1/3" />
          </View>
          <SkeletonBlock className="h-4 w-16" />
        </View>
      ))}
    </View>
  );
}

export function StickyFooter({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <View
      className={cn(
        'border-t border-line/80 bg-canvas px-5 pb-2 pt-3',
        className,
      )}
    >
      {children}
    </View>
  );
}
