import { CURRENCIES, DEFAULT_CURRENCY, type CurrencyCode } from './constants';

export type MoneyInput = number | string | null | undefined;

export function currencyInfo(currency: string = DEFAULT_CURRENCY) {
  return CURRENCIES.find((entry) => entry.code === currency) ?? CURRENCIES[0];
}

export function minorUnitFor(currency: string = DEFAULT_CURRENCY): number {
  return currencyInfo(currency).minorUnit;
}

export function toMinor(major: number, currency: string = DEFAULT_CURRENCY): number {
  const factor = 10 ** minorUnitFor(currency);
  return Math.round(major * factor);
}

export function fromMinor(minor: number, currency: string = DEFAULT_CURRENCY): number {
  return minor / 10 ** minorUnitFor(currency);
}

/**
 * Parse a human-entered amount ("2,000.50") into integer minor units.
 * Returns null for invalid or non-positive values unless allowZero is set.
 */
export function parseMoneyToMinor(
  input: MoneyInput,
  currency: string = DEFAULT_CURRENCY,
  options: { allowZero?: boolean } = {},
): number | null {
  if (input === null || input === undefined) return null;
  const cleaned = String(input).replace(/[,\s]/g, '').replace(currencySymbol(currency), '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  if (value < 0 || (!options.allowZero && value === 0)) return null;
  return Math.round(value * 10 ** minorUnitFor(currency));
}

export function currencySymbol(currency: string = DEFAULT_CURRENCY): string {
  return currencyInfo(currency).symbol;
}

/**
 * Format minor units for display. Whole amounts hide decimals: Rs. 12,000.
 */
export function formatMoney(
  minor: number,
  currency: string = DEFAULT_CURRENCY,
  options: { withSymbol?: boolean; showDecimals?: boolean; compact?: boolean } = {},
): string {
  const { withSymbol = true, showDecimals = false, compact = false } = options;
  const amount = fromMinor(minor, currency);
  const digits = showDecimals ? minorUnitFor(currency) : amount % 1 === 0 ? 0 : 2;
  let formatted: string;
  try {
    formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      notation: compact ? 'compact' : 'standard',
      compactDisplay: 'short',
    }).format(amount);
  } catch {
    formatted = amount.toFixed(digits);
  }
  return withSymbol ? `${currencySymbol(currency)}${compact ? '' : ' '}${formatted}`.trim() : formatted;
}

export function formatSignedMoney(
  minor: number,
  currency: string = DEFAULT_CURRENCY,
  direction?: 'IN' | 'OUT',
): string {
  const sign = direction === 'OUT' ? '−' : direction === 'IN' ? '+' : minor < 0 ? '−' : '+';
  return `${sign}${formatMoney(Math.abs(minor), currency)}`;
}

export function percentOf(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 10;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function sumMinor(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function safeMinor(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed);
}

export function isCurrencyCode(value: string): value is CurrencyCode {
  return CURRENCIES.some((c) => c.code === value);
}
