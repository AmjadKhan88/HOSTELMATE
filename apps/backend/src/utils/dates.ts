import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import isoWeek from 'dayjs/plugin/isoWeek';
import { env } from '../config/env';
import { Errors } from './errors';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isoWeek);

export const TIMEZONE = env.APP_TIMEZONE;

export function nowTz() {
  return dayjs().tz(TIMEZONE);
}

export function localStartOfDay(value: Date | string | dayjs.Dayjs = new Date()) {
  return dayjs(value).tz(TIMEZONE).startOf('day');
}

export function localEndOfDay(value: Date | string | dayjs.Dayjs = new Date()) {
  return dayjs(value).tz(TIMEZONE).endOf('day');
}

export function localStartOfMonth(value: Date | string | dayjs.Dayjs = new Date()) {
  return dayjs(value).tz(TIMEZONE).startOf('month');
}

export function localEndOfMonth(value: Date | string | dayjs.Dayjs = new Date()) {
  return dayjs(value).tz(TIMEZONE).endOf('month');
}

export function localStartOfWeek(value: Date | string | dayjs.Dayjs = new Date()) {
  return dayjs(value).tz(TIMEZONE).startOf('isoWeek');
}

export function startOfDayDate(value: Date | string | dayjs.Dayjs = new Date()): Date {
  return localStartOfDay(value).toDate();
}

export function endOfDayDate(value: Date | string | dayjs.Dayjs = new Date()): Date {
  return localEndOfDay(value).toDate();
}

export function startOfMonthDate(value: Date | string | dayjs.Dayjs = new Date()): Date {
  return localStartOfMonth(value).toDate();
}

export function endOfMonthDate(value: Date | string | dayjs.Dayjs = new Date()): Date {
  return localEndOfMonth(value).toDate();
}

export function startOfWeekDate(value: Date | string | dayjs.Dayjs = new Date()): Date {
  return localStartOfWeek(value).toDate();
}

export function monthLabel(value: Date | string | dayjs.Dayjs = new Date()): string {
  return dayjs(value).tz(TIMEZONE).format('MMMM YYYY');
}

export function periodDeadlineDate(base: Date, deadlineDay: number): Date {
  const day = Math.min(Math.max(deadlineDay, 1), 28);
  return dayjs(base).tz(TIMEZONE).date(day).endOf('day').toDate();
}

export function nextMonthPeriod(base: Date, deadlineDay: number): { startsAt: Date; deadline: Date } {
  const next = dayjs(base).tz(TIMEZONE).add(1, 'month');
  return {
    startsAt: next.startOf('month').toDate(),
    deadline: periodDeadlineDate(next.toDate(), deadlineDay),
  };
}

export function parseRange(
  from?: string,
  to?: string,
  defaults?: { from: Date; to: Date },
  maxDays = 370,
): { from: Date; to: Date } {
  const start = from ? localStartOfDay(from).toDate() : defaults?.from ?? localStartOfMonth().toDate();
  const end = to ? localEndOfDay(to).toDate() : defaults?.to ?? new Date();
  if (start > end) throw Errors.validation('Start date must be before end date', { field: 'from' });
  const days = dayjs(end).diff(dayjs(start), 'day');
  if (days > maxDays) {
    throw Errors.validation(`Report range cannot exceed ${maxDays} days`, { field: 'from' });
  }
  return { from: start, to: end };
}

export function dateKey(value: Date | string): string {
  return dayjs(value).tz(TIMEZONE).format('YYYY-MM-DD');
}

export function addDays(value: Date, days: number): Date {
  return dayjs(value).add(days, 'day').toDate();
}

export function daysBetween(start: Date, end: Date): number {
  return dayjs(end).startOf('day').diff(dayjs(start).startOf('day'), 'day');
}

export { dayjs };
