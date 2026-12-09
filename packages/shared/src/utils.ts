import type { PaymentStatus } from './constants';

export type DateLike = string | number | Date | null | undefined;

export function toDate(value: DateLike): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value: DateLike, options?: Intl.DateTimeFormatOptions): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options,
  }).format(date);
}

export function formatDateShort(value: DateLike): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date);
}

export function formatTime(value: DateLike): string {
  const date = toDate(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
}

export function formatDateTime(value: DateLike): string {
  const date = toDate(value);
  if (!date) return '—';
  return `${formatDateShort(date)} · ${formatTime(date)}`;
}

export function formatRelativeTime(value: DateLike): string {
  const date = toDate(value);
  if (!date) return '—';
  const diffMs = date.getTime() - Date.now();
  const absSeconds = Math.floor(Math.abs(diffMs) / 1000);
  if (absSeconds < 45) return diffMs <= 0 ? 'just now' : 'in a moment';
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, secondsInUnit] of units) {
    if (absSeconds >= secondsInUnit || unit === 'minute') {
      const amount = Math.round(diffMs / 1000 / secondsInUnit);
      // Hermes versions bundled with some Android builds do not provide
      // Intl.RelativeTimeFormat. Keep relative activity dates usable there.
      if (typeof Intl.RelativeTimeFormat === 'function') {
        return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(amount, unit);
      }

      const value = Math.abs(amount);
      const label = `${value} ${unit}${value === 1 ? '' : 's'}`;
      if (amount === 0) return `this ${unit}`;
      return amount < 0 ? `${label} ago` : `in ${label}`;
    }
  }
  return date.toISOString();
}

export function isSameDay(a: DateLike, b: DateLike = new Date()): boolean {
  const first = toDate(a);
  const second = toDate(b);
  if (!first || !second) return false;
  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
}

export function isPast(value: DateLike): boolean {
  const date = toDate(value);
  return !!date && date.getTime() < Date.now();
}

export function daysUntil(value: DateLike): number | null {
  const date = toDate(value);
  if (!date) return null;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(0, 0, 0, 0);
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

export function startOfWeekISO(value: DateLike = new Date()): string {
  const date = toDate(value) ?? new Date();
  const day = date.getDay();
  const diff = (day + 6) % 7; // Monday-based
  const start = new Date(date);
  start.setDate(date.getDate() - diff);
  start.setHours(0, 0, 0, 0);
  return start.toISOString();
}

export function startOfMonthISO(value: DateLike = new Date()): string {
  const date = toDate(value) ?? new Date();
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0).toISOString();
}

export function endOfMonthISO(value: DateLike = new Date()): string {
  const date = toDate(value) ?? new Date();
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999).toISOString();
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

const AVATAR_COLORS = [
  '#6C4EF6',
  '#F97316',
  '#0EA5E9',
  '#16B364',
  '#E5484D',
  '#D946EF',
  '#0F766E',
  '#F59E0B',
];

export function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]!;
}

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  PAID: { label: 'Paid', tone: 'success' },
  PARTIAL: { label: 'Partial', tone: 'warning' },
  UNPAID: { label: 'Unpaid', tone: 'neutral' },
  OVERDUE: { label: 'Overdue', tone: 'danger' },
};

export function humanizeEnum(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : plural ?? `${singular}s`}`;
}

export function truncate(value: string, max = 60): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1).trimEnd()}…`;
}

export function toDateInputValue(value: DateLike = new Date()): string {
  const date = toDate(value) ?? new Date();
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 10);
}

export function defaultPeriodLabel(value: DateLike = new Date()): string {
  const date = toDate(value) ?? new Date();
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(date);
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function getApiErrorMessage(error: unknown): string {
  if (!error) return 'Something went wrong. Please try again.';
  if (typeof error === 'string') return error;
  if (typeof error === 'object') {
    const anyError = error as {
      message?: string;
      response?: { data?: { error?: { message?: string } } };
    };
    return (
      anyError.response?.data?.error?.message ??
      anyError.message ??
      'Something went wrong. Please try again.'
    );
  }
  return 'Something went wrong. Please try again.';
}
