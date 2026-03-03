import { ActivityIndicator, Pressable, View, type PressableProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { tapFeedback } from '@/lib/haptics';
import { palette } from '@/theme/palette';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<PressableProps, 'children'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  className?: string;
  textClassName?: string;
  fullWidth?: boolean;
}

const containerVariants: Record<ButtonVariant, string> = {
  primary: 'bg-primary',
  secondary: 'bg-primary-pale',
  ghost: 'bg-transparent border border-line',
  danger: 'bg-danger',
  dark: 'bg-ink',
  success: 'bg-success',
};

const textVariants: Record<ButtonVariant, string> = {
  primary: 'text-white',
  secondary: 'text-primary-dark',
  ghost: 'text-ink',
  danger: 'text-white',
  dark: 'text-white',
  success: 'text-white',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-10 px-4 rounded-2xl',
  md: 'h-[52px] px-5 rounded-[18px]',
  lg: 'h-[58px] px-6 rounded-[20px]',
};

const textSizes: Record<ButtonSize, string> = {
  sm: 'text-[13px] leading-[18px]',
  md: 'text-[15px] leading-[20px]',
  lg: 'text-[16px] leading-[22px]',
};

function spinnerColor(variant: ButtonVariant): string {
  if (variant === 'primary' || variant === 'danger' || variant === 'dark' || variant === 'success') {
    return '#FFFFFF';
  }
  return palette.primary;
}

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  className,
  textClassName,
  fullWidth = true,
  disabled,
  onPress,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={(event) => {
        tapFeedback();
        onPress?.(event);
      }}
      className={cn(
        'flex-row items-center justify-center gap-2',
        containerVariants[variant],
        sizes[size],
        fullWidth && 'w-full',
        isDisabled && 'opacity-45',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor(variant)} />
      ) : (
        <>
          {leftIcon}
          <AppText
            variant="bodyStrong"
            tone="inherit"
            className={cn('font-sans-bold', textVariants[variant], textSizes[size], textClassName)}
          >
            {title}
          </AppText>
          {rightIcon}
        </>
      )}
    </Pressable>
  );
}

interface IconButtonProps extends Omit<PressableProps, 'children'> {
  name: React.ComponentProps<typeof Ionicons>['name'];
  size?: number;
  color?: string;
  variant?: 'white' | 'soft' | 'dark' | 'ghost' | 'primary';
  className?: string;
  badge?: number;
}

const iconButtonVariants = {
  white: 'bg-white',
  soft: 'bg-primary-pale',
  dark: 'bg-ink',
  ghost: 'bg-transparent border border-line',
  primary: 'bg-primary',
} as const;

export function IconButton({
  name,
  size = 20,
  color,
  variant = 'white',
  className,
  badge,
  onPress,
  ...rest
}: IconButtonProps) {
  const iconColor =
    color ??
    (variant === 'dark' || variant === 'primary'
      ? '#FFFFFF'
      : variant === 'soft'
        ? palette.primary
        : palette.ink);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={(event) => {
        tapFeedback();
        onPress?.(event);
      }}
      className={cn(
        'h-11 w-11 items-center justify-center rounded-full',
        iconButtonVariants[variant],
        className,
      )}
      {...rest}
    >
      <Ionicons name={name} size={size} color={iconColor} />
      {badge && badge > 0 ? (
        <View className="absolute right-1.5 top-1 min-h-[17px] min-w-[17px] items-center justify-center rounded-full bg-danger px-1">
          <AppText
            variant="captionStrong"
            tone="white"
            className="text-[9px] leading-[12px]"
            maxFontSizeMultiplier={1.2}
          >
            {badge > 99 ? '99+' : badge}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
