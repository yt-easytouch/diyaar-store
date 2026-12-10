// Live-update (OTA) and native-update configuration.
//
// A build is pinned to one channel at compile time: `test` builds follow the test
// channel, release builds follow `live`. Both are served by the update server at
// updates-apps.yool.tech — the app is registered there as so.diyaar.business.

import { APP_CONFIG } from '@/app-config';
import { getDeviceId } from '@/lib/deviceId';

export type UpdateChannel = 'test' | 'live';

export const UPDATE_CHANNEL: UpdateChannel =
  (import.meta.env.VITE_UPDATE_CHANNEL as UpdateChannel) || 'live';

const BASE_URL = (import.meta.env.VITE_UPDATE_SERVER_URL as string) || '';

// Empty when unset — the updater treats that as "disabled" so local and web builds
// never poll for updates.
export const UPDATES_ENABLED = BASE_URL !== '';

export interface OtaResponse {
  available: boolean;
  versionCode: number;
  versionName: string;
  url: string;
  checksum?: string;
  mandatory?: boolean;
  notes?: string;
  /** The newest bundle needs a newer binary than this install — offer the store instead. */
  nativeUpdateRequired?: boolean;
}

export interface NativeResponse {
  available: boolean;
  versionCode: number;
  versionName: string;
  storeUrl: string;
  storeWebUrl: string;
  downloadUrl: string | null;
  mandatory?: boolean;
  notes?: string;
}

function url(path: string, params: Record<string, string>): string {
  return `${BASE_URL.replace(/\/$/, '')}${path}?${new URLSearchParams({ ...params, device_id: getDeviceId() })}`;
}

export function otaCheckUrl(platform: string, nativeVersion: number): string {
  return url('/api/ota', {
    package_id: APP_CONFIG.packageId,
    channel: UPDATE_CHANNEL,
    version_code: String(APP_CONFIG.versionCode),
    version_name: APP_CONFIG.versionName,
    native_version: String(nativeVersion),
    platform,
  });
}

export function nativeCheckUrl(platform: string, nativeVersion: number): string {
  return url('/api/native', {
    package_id: APP_CONFIG.packageId,
    channel: UPDATE_CHANNEL,
    version_code: String(nativeVersion),
    platform,
  });
}
