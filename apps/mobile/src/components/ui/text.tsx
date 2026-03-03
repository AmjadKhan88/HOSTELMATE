import { Text, type TextProps } from 'react-native';
import { cn } from '@/lib/utils';

export type TextVariant =
  | 'hero'
  | 'display'
  | 'title'
  | 'heading'
  | 'subtitle'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'captionStrong'
  | 'label'
  | 'amount'
  | 'amountSmall';

const variants: Record<TextVariant, string> = {
  hero: 'font-sans-extrabold text-[34px] leading-[40px] tracking-[-0.8px]',
  display: 'font-sans-extrabold text-[28px] leading-[34px] tracking-[-0.5px]',
  title: 'font-sans-extrabold text-[22px] leading-[29px] tracking-[-0.3px]',
  heading: 'font-sans-bold text-[18px] leading-[25px]',
  subtitle: 'font-sans-semibold text-[16px] leading-[23px]',
  body: 'font-sans text-[14px] leading-[21px]',
  bodyStrong: 'font-sans-semibold text-[14px] leading-[21px]',
  caption: 'font-sans text-[12px] leading-[18px]',
  captionStrong: 'font-sans-semibold text-[12px] leading-[18px]',
  label: 'font-sans-semibold text-[11px] leading-[16px] tracking-[0.6px] uppercase',
  amount: 'font-sans-extrabold text-[31px] leading-[38px] tracking-[-0.8px]',
  amountSmall: 'font-sans-bold text-[18px] leading-[24px]',
};

export type TextTone =
  | 'default'
  | 'muted'
  | 'faint'
  | 'white'
  | 'primary'
  | 'success'
  | 'danger'
  | 'warning'
  | 'inherit';

const tones: Record<TextTone, string> = {
  default: 'text-ink',
  muted: 'text-ink-muted',
  faint: 'text-ink-faint',
  white: 'text-white',
  primary: 'text-primary',
  success: 'text-success-dark',
  danger: 'text-danger-dark',
  warning: 'text-warning-dark',
  inherit: '',
};

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  align?: 'left' | 'center' | 'right';
  className?: string;
  children?: React.ReactNode;
}

export function AppText({
  variant = 'body',
  tone = 'default',
  align,
  className,
  children,
  ...rest
}: AppTextProps) {
  return (
    <Text
      className={cn(
        variants[variant],
        tones[tone],
        align === 'center' && 'text-center',
        align === 'right' && 'text-right',
        className,
      )}
      {...rest}
    >
      {children}
    </Text>
  );
}
