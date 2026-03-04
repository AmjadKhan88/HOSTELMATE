import { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  type ViewProps,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { AppText } from '@/components/ui/text';
import { IconButton } from '@/components/ui/button';
import { cn, initials } from '@/lib/utils';
import { palette, shadows } from '@/theme/palette';

export function Card({ children, className, ...rest }: ViewProps & { className?: string }) {
  return (
    <View className={cn('rounded-[26px] bg-white p-5', className)} style={shadows.card} {...rest}>
      {children}
    </View>
  );
}

const avatarPalette = ['#6C4EF6', '#0EA5E9', '#EC4899', '#F59E0B', '#12B981', '#8B5CF6', '#F04438'];

interface AvatarProps {
  name?: string | null;
  uri?: string | null;
  size?: number;
  className?: string;
  ring?: boolean;
  rounded?: boolean;
}

export function Avatar({
  name,
  uri,
  size = 44,
  className,
  ring = false,
  rounded = true,
}: AvatarProps) {
  const label = initials(name);
  const colorIndex = label.charCodeAt(0) % avatarPalette.length;
  return (
    <View
      className={cn(
        'items-center justify-center overflow-hidden bg-primary-pale',
        rounded ? 'rounded-full' : 'rounded-2xl',
        ring && 'border-2 border-white',
        className,
      )}
      style={{
        width: size,
        height: size,
        backgroundColor: uri ? palette.primaryPale : avatarPalette[colorIndex],
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
        />
      ) : (
        <AppText
          tone="white"
          className="font-sans-bold"
          style={{ fontSize: size * 0.34, lineHeight: size * 0.42 }}
          maxFontSizeMultiplier={1.2}
        >
          {label}
        </AppText>
      )}
    </View>
  );
}

export type BadgeTone = 'primary' | 'success' | 'danger' | 'warning' | 'neutral' | 'dark';

const badgeTones: Record<BadgeTone, { container: string; text: string }> = {
  primary: { container: 'bg-primary-pale', text: 'text-primary-dark' },
  success: { container: 'bg-success-soft', text: 'text-success-dark' },
  danger: { container: 'bg-danger-soft', text: 'text-danger-dark' },
  warning: { container: 'bg-warning-soft', text: 'text-warning-dark' },
  neutral: { container: 'bg-lilac', text: 'text-ink-muted' },
  dark: { container: 'bg-ink', text: 'text-white' },
};

export function Badge({
  label,
  tone = 'neutral',
  className,
  icon,
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}) {
  const colors = badgeTones[tone];
  return (
    <View className={cn('flex-row items-center gap-1 rounded-full px-2.5 py-1', colors.container, className)}>
      {icon ? (
        <Ionicons
          name={icon}
          size={11}
          color={tone === 'dark' ? '#FFFFFF' : tone === 'success' ? palette.successDark : tone === 'danger' ? palette.dangerDark : tone === 'warning' ? palette.warningDark : palette.primaryDark}
        />
      ) : null}
      <AppText variant="captionStrong" className={cn('text-[10px] leading-[14px]', colors.text)}>
        {label}
      </AppText>
    </View>
  );
}

export function ProgressBar({
  value,
  className,
  barClassName,
  height = 8,
}: {
  value: number;
  className?: string;
  barClassName?: string;
  height?: number;
}) {
  const percentage = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View
      className={cn('w-full overflow-hidden rounded-full bg-primary-pale', className)}
      style={{ height }}
    >
      <View
        className={cn('h-full rounded-full bg-primary', barClassName)}
        style={{ width: `${percentage * 100}%` }}
      />
    </View>
  );
}

export interface SegmentOption<T extends string> {
  label: string;
  value: T;
  badge?: number;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: Array<SegmentOption<T>>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <View className={cn('flex-row rounded-[18px] bg-lilac p-1', className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            className={cn(
              'flex-1 flex-row items-center justify-center gap-1.5 rounded-[14px] px-2 py-2.5',
              active && 'bg-white',
            )}
            style={active ? { shadowColor: '#2F2360', shadowOpacity: 0.08, shadowRadius: 8, elevation: 1 } : undefined}
          >
            <AppText
              variant="captionStrong"
              tone={active ? 'default' : 'muted'}
              numberOfLines={1}
              className="text-[12px]"
            >
              {option.label}
            </AppText>
            {option.badge && option.badge > 0 ? (
              <View className="min-w-[16px] items-center justify-center rounded-full bg-danger px-1">
                <AppText tone="white" className="font-sans-bold text-[9px] leading-[13px]">
                  {option.badge > 99 ? '99+' : option.badge}
                </AppText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  scroll?: boolean;
  className?: string;
}

export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  scroll = false,
  className,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View className="flex-1 justify-end">
        <Pressable className="absolute inset-0 bg-ink/45" onPress={onClose} accessibilityLabel="Close" />
        <View
          className={cn('max-h-[90%] rounded-t-[32px] bg-white px-5 pt-2', className)}
          style={{ paddingBottom: Math.max(insets.bottom, 16) + 10 }}
        >
          <View className="mb-3 h-1.5 w-11 self-center rounded-full bg-line" />
          {title ? (
            <View className="mb-4 flex-row items-start justify-between gap-4">
              <View className="flex-1">
                <AppText variant="heading">{title}</AppText>
                {subtitle ? (
                  <AppText variant="caption" tone="muted" className="mt-1">
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
              <IconButton name="close" variant="soft" size={18} onPress={onClose} className="h-9 w-9" />
            </View>
          ) : null}
          {scroll ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="pb-2"
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </View>
    </Modal>
  );
}

export function ConfirmSheet({
  visible,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  loading = false,
  tone = 'danger',
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  loading?: boolean;
  tone?: 'danger' | 'primary';
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <AppText variant="body" tone="muted" className="mb-6">
        {message}
      </AppText>
      <View className="flex-row gap-3">
        <Pressable
          onPress={onClose}
          className="h-[50px] flex-1 items-center justify-center rounded-[18px] border border-line bg-white active:opacity-70"
        >
          <AppText variant="bodyStrong">Cancel</AppText>
        </Pressable>
        <Pressable
          onPress={onConfirm}
          disabled={loading}
          className={cn(
            'h-[50px] flex-1 items-center justify-center rounded-[18px] active:opacity-80',
            tone === 'danger' ? 'bg-danger' : 'bg-primary',
            loading && 'opacity-50',
          )}
        >
          <AppText variant="bodyStrong" tone="white">
            {loading ? 'Please wait…' : confirmLabel}
          </AppText>
        </Pressable>
      </View>
    </Sheet>
  );
}

interface ListRowProps {
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  iconColor?: string;
  iconBackground?: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  danger?: boolean;
  className?: string;
  accessory?: React.ReactNode;
}

export function ListRow({
  icon,
  iconColor = palette.primary,
  iconBackground = palette.primaryPale,
  title,
  subtitle,
  right,
  onPress,
  showChevron = true,
  danger = false,
  className,
  accessory,
}: ListRowProps) {
  const content = (
    <>
      {icon ? (
        <View
          className="h-10 w-10 items-center justify-center rounded-[14px]"
          style={{ backgroundColor: iconBackground }}
        >
          <Ionicons name={icon} size={19} color={danger ? palette.danger : iconColor} />
        </View>
      ) : null}
      <View className="flex-1">
        <AppText variant="bodyStrong" tone={danger ? 'danger' : 'default'} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={1} className="mt-0.5">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {accessory}
      {onPress && showChevron ? (
        <Ionicons name="chevron-forward" size={17} color={palette.inkFaint} />
      ) : null}
    </>
  );

  if (!onPress) {
    return <View className={cn('flex-row items-center gap-3', className)}>{content}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={cn('flex-row items-center gap-3 active:opacity-60', className)}
    >
      {content}
    </Pressable>
  );
}

export function InfoBanner({
  icon = 'information-circle-outline',
  title,
  message,
  tone = 'primary',
  className,
}: {
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  title?: string;
  message: string;
  tone?: 'primary' | 'warning' | 'danger' | 'success';
  className?: string;
}) {
  const tones = {
    primary: { border: 'border-primary/15', bg: 'bg-primary-wash', icon: palette.primary },
    warning: { border: 'border-warning/20', bg: 'bg-warning-soft/60', icon: palette.warning },
    danger: { border: 'border-danger/15', bg: 'bg-danger-soft/60', icon: palette.danger },
    success: { border: 'border-success/15', bg: 'bg-success-soft/60', icon: palette.success },
  } as const;
  const selected = tones[tone];
  return (
    <View className={cn('flex-row gap-3 rounded-[20px] border p-3.5', selected.border, selected.bg, className)}>
      <Ionicons name={icon} size={19} color={selected.icon} />
      <View className="flex-1">
        {title ? (
          <AppText variant="captionStrong" className="mb-0.5 text-[12px]">
            {title}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted" className="leading-[18px]">
          {message}
        </AppText>
      </View>
    </View>
  );
}

type ToastKind = 'success' | 'error' | 'info';

interface ToastState {
  current: { id: number; kind: ToastKind; message: string } | null;
  show: (kind: ToastKind, message: string) => void;
  hide: () => void;
}

let toastID = 0;
let currentTimer: ReturnType<typeof setTimeout> | null = null;

export const useToastStore = create<ToastState>((set) => ({
  current: null,
  show: (kind, message) => {
    toastID += 1;
    const id = toastID;
    if (currentTimer) clearTimeout(currentTimer);
    set({ current: { id, kind, message } });
    currentTimer = setTimeout(() => {
      if (useToastStore.getState().current?.id === id) set({ current: null });
    }, 3400);
  },
  hide: () => {
    if (currentTimer) clearTimeout(currentTimer);
    set({ current: null });
  },
}));

export const toast = {
  success: (message: string) => useToastStore.getState().show('success', message),
  error: (message: string) => useToastStore.getState().show('error', message),
  info: (message: string) => useToastStore.getState().show('info', message),
};

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const current = useToastStore((state) => state.current);
  const hide = useToastStore((state) => state.hide);
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-14)).current;

  useEffect(() => {
    if (!current) return;
    opacity.setValue(0);
    translateY.setValue(-14);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 230,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [current, opacity, translateY]);

  if (!current) return null;

  const config = {
    success: { icon: 'checkmark-circle' as const, color: palette.success },
    error: { icon: 'alert-circle' as const, color: palette.danger },
    info: { icon: 'information-circle' as const, color: palette.primarySoft },
  }[current.kind];

  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: insets.top + 8,
        left: 16,
        right: 16,
        zIndex: 100,
        opacity,
        transform: [{ translateY }],
      }}
    >
      <Pressable
        onPress={hide}
        className="flex-row items-center gap-2.5 rounded-[18px] bg-ink px-4 py-3.5"
        style={shadows.float}
      >
        <Ionicons name={config.icon} size={21} color={config.color} />
        <AppText variant="bodyStrong" tone="white" className="flex-1 text-[13px]">
          {current.message}
        </AppText>
        <Ionicons name="close" size={16} color="#8F8BA6" />
      </Pressable>
    </Animated.View>
  );
}
