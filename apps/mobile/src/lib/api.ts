import axios, {
  type AxiosError,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios';
import type { ApiErrorBody, AuthSessionDTO, PaginationMeta } from '@hostelmate/shared';
import { API_URL } from './apiBase';
import { createIdempotencyKey } from './idempotency';
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  getSession,
  saveSession,
} from './session';

export interface Envelope<T> {
  data: T;
  meta?: PaginationMeta;
}

export interface PaginatedData<T> {
  items: T[];
  meta: PaginationMeta;
}

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const api = axios.create({
  baseURL: API_URL,
  timeout: 25_000,
  headers: { Accept: 'application/json' },
});

const refreshClient = axios.create({
  baseURL: API_URL,
  timeout: 20_000,
  headers: { Accept: 'application/json' },
});

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  const session = getSession();
  if (!session?.refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const response = await refreshClient.post<Envelope<AuthSessionDTO>>('/auth/refresh', {
        refreshToken: session.refreshToken,
      });
      const next = response.data.data;
      await saveSession(next);
      return next.accessToken;
    } catch {
      await clearSession();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token && !config.headers.has('Authorization')) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (config.method ?? 'get').toLowerCase();
  if (
    ['post', 'put', 'patch', 'delete'].includes(method) &&
    !config.headers.has('Idempotency-Key')
  ) {
    config.headers.set('Idempotency-Key', createIdempotencyKey());
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config as RetryableConfig | undefined;
    const status = error.response?.status;
    const url = config?.url ?? '';
    const isAuthFlow =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/forgot-password') ||
      url.includes('/auth/reset-password');

    if (status === 401 && config && !config._retry && !isAuthFlow && getRefreshToken()) {
      config._retry = true;
      const token = await refreshAccessToken();
      if (token) {
        config.headers.set('Authorization', `Bearer ${token}`);
        return api(config);
      }
    }

    return Promise.reject(normalizeApiError(error));
  },
);

export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    const body = error.response?.data;
    const status = error.response?.status ?? 0;
    if (body?.error) {
      return new ApiError(status, body.error.code, body.error.message, body.error.details);
    }
    if (error.code === 'ECONNABORTED') {
      return new ApiError(status, 'TIMEOUT', 'The request timed out. Please try again.');
    }
    if (!error.response) {
      return new ApiError(
        0,
        'NETWORK_ERROR',
        'Could not reach HostelMate. Check your connection and try again.',
      );
    }
    return new ApiError(status, 'REQUEST_FAILED', 'The request could not be completed.');
  }
  if (error instanceof Error) {
    return new ApiError(0, 'UNKNOWN', error.message);
  }
  return new ApiError(0, 'UNKNOWN', 'Something went wrong. Please try again.');
}

export async function getData<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.get<Envelope<T>>(url, config);
  return response.data.data;
}

export async function getPaginated<T>(
  url: string,
  config?: AxiosRequestConfig,
): Promise<PaginatedData<T>> {
  const response = await api.get<Envelope<T[]>>(url, config);
  const meta = response.data.meta;
  return {
    items: response.data.data,
    meta: meta ?? {
      page: 1,
      limit: response.data.data.length,
      total: response.data.data.length,
      pages: 1,
    },
  };
}

export async function postData<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await api.post<Envelope<T>>(url, body, config);
  return response.data.data;
}

export async function patchData<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await api.patch<Envelope<T>>(url, body, config);
  return response.data.data;
}

export async function deleteData<T>(
  url: string,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await api.delete<Envelope<T>>(url, config);
  return response.data.data;
}

export function getErrorMessage(error: unknown): string {
  return normalizeApiError(error).message;
}

export function getErrorCode(error: unknown): string {
  return normalizeApiError(error).code;
}

export { refreshAccessToken };
