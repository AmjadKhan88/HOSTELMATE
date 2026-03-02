import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type { ExportFormat, UploadDTO } from '@hostelmate/shared';
import { api, getErrorMessage, type Envelope } from '@/lib/api';
import { API_URL } from '@/lib/apiBase';
import { getAccessToken } from '@/lib/session';

export interface UploadableAsset {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

const MIME_BY_FORMAT: Record<ExportFormat, string> = {
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

export async function uploadFile(
  asset: UploadableAsset,
  purpose: 'receipt' | 'avatar' | 'group-avatar',
): Promise<UploadDTO> {
  const form = new FormData();

  if (Platform.OS === 'web') {
    const blob = await fetch(asset.uri).then((response) => response.blob());
    form.append('file', blob, asset.name);
  } else {
    form.append(
      'file',
      {
        uri: asset.uri,
        name: asset.name,
        type: asset.mimeType,
      } as unknown as Blob,
    );
  }

  const response = await api.post<Envelope<UploadDTO>>(
    `/uploads?purpose=${encodeURIComponent(purpose)}`,
    form,
    { timeout: 60_000 },
  );
  return response.data.data;
}

export async function downloadReport(
  groupId: string,
  format: ExportFormat,
  query: Record<string, string | undefined>,
): Promise<string | null> {
  const params = new URLSearchParams();
  params.set('format', format);
  Object.entries(query).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });

  const url = `${API_URL}/groups/${groupId}/reports/export?${params.toString()}`;
  const filename = `hostelmate-report-${new Date().toISOString().slice(0, 10)}.${format}`;

  if (Platform.OS === 'web') {
    const response = await fetch(url, {
      headers: {
        ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
      },
    });
    if (!response.ok) {
      let message = 'The report could not be exported.';
      try {
        const body = (await response.json()) as { error?: { message?: string } };
        message = body.error?.message ?? message;
      } catch {
        // Ignore non-JSON errors.
      }
      throw new Error(message);
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
    return null;
  }

  const destination = `${FileSystem.cacheDirectory}${filename}`;
  const result = await FileSystem.downloadAsync(url, destination, {
    headers: getAccessToken()
      ? { Authorization: `Bearer ${getAccessToken()}` }
      : {},
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error('The report could not be exported. Please try again.');
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(result.uri, {
      mimeType: MIME_BY_FORMAT[format],
      dialogTitle: 'Share HostelMate report',
      UTI:
        format === 'pdf'
          ? 'com.adobe.pdf'
          : format === 'xlsx'
            ? 'org.openxmlformats.spreadsheetml.sheet'
            : 'public.comma-separated-values-text',
    });
  }
  return result.uri;
}

export function fileTooLarge(size: number | undefined, maxBytes = 8 * 1024 * 1024): boolean {
  return typeof size === 'number' && size > maxBytes;
}

export function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export { getErrorMessage };
export { API_URL };
