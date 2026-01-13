import type { Response } from 'express';
import { Types } from 'mongoose';
import type { PaginationMeta } from '@hostelmate/shared';
import { AppError, Errors } from './errors';

export interface PageParams {
  page: number;
  limit: number;
  skip: number;
}

export function getPaging(query: { page?: number; limit?: number }): PageParams {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

export function buildMeta(page: number, limit: number, total: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

export function sendData<T>(
  res: Response,
  data: T,
  status = 200,
  meta?: PaginationMeta | Record<string, unknown>,
): void {
  res.status(status).json({ data, ...(meta ? { meta } : {}) });
}

export function sendPaginated<T>(
  res: Response,
  items: T[],
  meta: PaginationMeta,
  status = 200,
): void {
  res.status(status).json({ data: items, meta });
}

export function sendOk(res: Response, message?: string): void {
  res.json({ data: { success: true, ...(message ? { message } : {}) } });
}

export function parseObjectId(value: string, field = 'id'): Types.ObjectId {
  if (!Types.ObjectId.isValid(value)) {
    throw new AppError(400, 'INVALID_ID', `Invalid ${field}`, { field });
  }
  return new Types.ObjectId(value);
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parseDate(value: string, field = 'date'): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, 'INVALID_DATE', `Invalid ${field}`);
  }
  return date;
}

export function assertNotFuture(date: Date, field: string, graceMinutes = 60): void {
  if (date.getTime() > Date.now() + graceMinutes * 60_000) {
    throw Errors.validation(`${field} cannot be in the future`, { field });
  }
}

export function pickString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}
