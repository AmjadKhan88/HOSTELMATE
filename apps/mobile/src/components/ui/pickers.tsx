import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDate } from '@hostelmate/shared';
import { AppText } from '@/components/ui/text';
import { Sheet } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import { palette } from '@/theme/palette';

export function PickerField({
  label,
  value,
  placeholder,
  onPress,
  leftIcon,
  error,
  hint,
  disabled = false,
}: {
  label?: string;
  value?: string | null;
  placeholder: string;
  onPress: () => void;
  leftIcon?: React.ReactNode;
  error?: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <View className="w-full">
      {label ? (
        <AppText variant="captionStrong" tone="muted" className="mb-2">
          {label}
        </AppText>
      ) : null}
      <Pressable
        onPress={onPress}
        disabled={disabled}
        className={cn(
          'h-[54px] flex-row items-center gap-2.5 rounded-[18px] border bg-white px-4 active:opacity-70',
          error ? 'border-danger bg-danger-soft/30' : 'border-line',
          disabled && 'opacity-50',
        )}
      >
        {leftIcon}
        <AppText
          variant="body"
          tone={value ? 'default' : 'faint'}
          numberOfLines={1}
          className="flex-1 text-[15px]"
        >
          {value || placeholder}
        </AppText>
        <Ionicons name="chevron-down" size={16} color={palette.inkFaint} />
      </Pressable>
      {error ? (
        <AppText variant="caption" tone="danger" className="ml-1 mt-1.5">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="faint" className="ml-1 mt-1.5">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function DateField({
  label,
  value,
  onChange,
  placeholder = 'Choose a date',
  error,
  hint,
  minimumDate,
  maximumDate,
  clearable = false,
}: {
  label?: string;
  value?: string | null;
  onChange: (iso: string | null) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  minimumDate?: Date;
  maximumDate?: Date;
  clearable?: boolean;
}) {
  const selected = value ? new Date(value) : null;
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState<Date>(() => {
    const date = selected && !Number.isNaN(selected.getTime()) ? selected : new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const result: Array<number | null> = Array.from({ length: offset }, () => null);
    for (let day = 1; day <= daysInMonth; day += 1) result.push(day);
    while (result.length % 7 !== 0) result.push(null);
    return result;
  }, [cursor]);

  const rows = useMemo(() => {
    const result: Array<Array<number | null>> = [];
    for (let index = 0; index < cells.length; index += 7) {
      result.push(cells.slice(index, index + 7));
    }
    return result;
  }, [cells]);

  const today = new Date();
  const min = minimumDate ? startOfDay(minimumDate) : null;
  const max = maximumDate ? startOfDay(maximumDate) : null;

  const openPicker = () => {
    const base = selected && !Number.isNaN(selected.getTime()) ? selected : new Date();
    setCursor(new Date(base.getFullYear(), base.getMonth(), 1));
    setOpen(true);
  };

  const pickDay = (day: number) => {
    const next = new Date(cursor.getFullYear(), cursor.getMonth(), day, 12, 0, 0, 0);
    onChange(next.toISOString());
    setOpen(false);
  };

  const monthLabel = new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
  }).format(cursor);

  return (
    <View>
      <PickerField
        label={label}
        value={
          value
            ? formatDate(value, { day: 'numeric', month: 'short', year: 'numeric' })
            : null
        }
        placeholder={placeholder}
        onPress={openPicker}
        error={error}
        hint={hint}
        leftIcon={<Ionicons name="calendar-outline" size={18} color={palette.inkFaint} />}
      />

      <Sheet visible={open} onClose={() => setOpen(false)} title={label ?? 'Choose date'}>
        <View className="flex-row items-center justify-between">
          <Pressable
            onPress={() =>
              setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))
            }
            className="h-10 w-10 items-center justify-center rounded-full bg-lilac active:opacity-60"
          >
            <Ionicons name="chevron-back" size={19} color={palette.ink} />
          </Pressable>
          <AppText variant="subtitle">{monthLabel}</AppText>
          <Pressable
            onPress={() =>
              setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))
            }
            className="h-10 w-10 items-center justify-center rounded-full bg-lilac active:opacity-60"
          >
            <Ionicons name="chevron-forward" size={19} color={palette.ink} />
          </Pressable>
        </View>

        <View className="mt-4 flex-row">
          {WEEKDAYS.map((day) => (
            <View key={day} className="flex-1 items-center py-1">
              <AppText variant="captionStrong" tone="faint" className="text-[10px]">
                {day}
              </AppText>
            </View>
          ))}
        </View>

        <View className="mt-1">
          {rows.map((row, rowIndex) => (
            <View key={rowIndex} className="flex-row">
              {row.map((day, dayIndex) => {
                if (!day) {
                  return <View key={`blank-${rowIndex}-${dayIndex}`} className="h-11 flex-1" />;
                }
                const date = new Date(cursor.getFullYear(), cursor.getMonth(), day);
                const disabled =
                  (min && date.getTime() < min.getTime()) ||
                  (max && date.getTime() > max.getTime());
                const active =
                  selected && !Number.isNaN(selected.getTime()) && isSameCalendarDay(date, selected);
                const isToday = isSameCalendarDay(date, today);
                return (
                  <Pressable
                    key={`${rowIndex}-${day}`}
                    onPress={() => pickDay(day)}
                    disabled={Boolean(disabled)}
                    className="h-11 flex-1 items-center justify-center"
                  >
                    <View
                      className={cn(
                        'h-9 w-9 items-center justify-center rounded-full',
                        active ? 'bg-primary' : isToday ? 'bg-primary-pale' : '',
                        disabled && 'opacity-30',
                      )}
                    >
                      <AppText
                        variant="captionStrong"
                        tone={active ? 'white' : 'default'}
                        className={cn('text-[12px]', active && 'font-sans-bold')}
                      >
                        {day}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <View className="mt-4 flex-row gap-3">
          <Pressable
            onPress={() => {
              setCursor(new Date(today.getFullYear(), today.getMonth(), 1));
              pickDay(today.getDate());
            }}
            className="h-12 flex-1 items-center justify-center rounded-[16px] bg-primary-pale active:opacity-70"
          >
            <AppText variant="captionStrong" tone="primary">
              Today
            </AppText>
          </Pressable>
          {clearable ? (
            <Pressable
              onPress={() => {
                onChange(null);
                setOpen(false);
              }}
              className="h-12 flex-1 items-center justify-center rounded-[16px] border border-line bg-white active:opacity-70"
            >
              <AppText variant="captionStrong" tone="muted">
                Clear
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}
