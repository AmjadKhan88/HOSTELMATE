import { forwardRef, useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { AppText } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { palette } from '@/theme/palette';

export interface InputProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerClassName?: string;
  inputClassName?: string;
  labelRight?: React.ReactNode;
}

export const Input = forwardRef<React.ComponentRef<typeof TextInput>, InputProps>(function Input(
  {
    label,
    hint,
    error,
    leftIcon,
    rightElement,
    containerClassName,
    inputClassName,
    labelRight,
    multiline,
    style,
    onFocus,
    onBlur,
    editable = true,
    ...rest
  },
  ref,
) {
  const [focused, setFocused] = useState(false);

  return (
    <View className={cn('w-full', containerClassName)}>
      {label || labelRight ? (
        <View className="mb-2 flex-row items-center justify-between">
          {label ? (
            <AppText variant="captionStrong" tone="muted">
              {label}
            </AppText>
          ) : (
            <View />
          )}
          {labelRight}
        </View>
      ) : null}
      <View
        className={cn(
          'flex-row items-center gap-2.5 rounded-[18px] border bg-white px-4',
          multiline ? 'min-h-[110px] items-start py-3' : 'h-[54px]',
          focused && !error ? 'border-primary' : 'border-line',
          error ? 'border-danger bg-danger-soft/30' : '',
          !editable && 'bg-lilac/70',
        )}
      >
        {leftIcon ? <View className="pb-0.5">{leftIcon}</View> : null}
        <TextInput
          ref={ref}
          multiline={multiline}
          editable={editable}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          placeholderTextColor={palette.inkFaint}
          className={cn(
            'flex-1 py-0 font-sans text-[15px] text-ink outline-none focus:outline-none',
            multiline && 'min-h-[82px] pt-0.5',
            inputClassName,
          )}
          style={multiline ? [{ textAlignVertical: 'top' }, style] : style}
          {...rest}
        />
        {rightElement ? <View>{rightElement}</View> : null}
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" className="mt-1.5 ml-1">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="faint" className="mt-1.5 ml-1">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
});

export interface AmountInputProps {
  value: string;
  onChangeText: (value: string) => void;
  currency: string;
  symbol: string;
  label?: string;
  hint?: string;
  error?: string;
  autoFocus?: boolean;
  placeholder?: string;
}

export function AmountInput({
  value,
  onChangeText,
  currency,
  symbol,
  label = 'Amount',
  hint,
  error,
  autoFocus,
  placeholder = '0',
}: AmountInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View className="w-full">
      <AppText variant="label" tone="faint" className="mb-2 ml-1">
        {label}
      </AppText>
      <View
        className={cn(
          'rounded-[24px] border bg-white px-5 py-4',
          focused && !error ? 'border-primary' : 'border-line',
          error ? 'border-danger bg-danger-soft/20' : '',
        )}
      >
        <View className="flex-row items-center gap-2">
          <AppText variant="captionStrong" tone="muted" className="pt-1">
            {symbol}
          </AppText>
          <TextInput
            value={value}
            onChangeText={(text) => {
              const normalized = text.replace(/,/g, '').replace(/[^0-9.]/g, '');
              const [whole = '', ...decimals] = normalized.split('.');
              const next =
                decimals.length > 0
                  ? `${whole.slice(0, 12)}.${decimals.join('').slice(0, 2)}`
                  : whole.slice(0, 12);
              onChangeText(next);
            }}
            keyboardType="decimal-pad"
            autoFocus={autoFocus}
            placeholder={placeholder}
            placeholderTextColor="#C8C4D8"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="flex-1 py-0 font-sans-extrabold text-[32px] leading-[40px] tracking-[-0.6px] text-ink outline-none"
          />
          <AppText variant="captionStrong" tone="faint">
            {currency}
          </AppText>
        </View>
      </View>
      {error ? (
        <AppText variant="caption" tone="danger" className="mt-1.5 ml-1">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="faint" className="mt-1.5 ml-1">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}
