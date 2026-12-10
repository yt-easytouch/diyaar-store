import { useState, useEffect } from 'react';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { APP_CONFIG } from '@/app-config';
import {
  UPDATES_ENABLED,
  otaCheckUrl,
  nativeCheckUrl,
  OtaResponse,
  NativeResponse,
} from '@/config/update';

export interface OtaUpdate {
  versionName: string;
  downloadLink: string;
  checksum?: string;
  versionCode: number;
  timestamp: number;
  mandatory: boolean;
}

export interface NativeUpdate {
  versionName: string;
  versionCode: number;
  storeUrl: string;
  storeWebUrl: string;
  mandatory: boolean;
}

/**
 * The binary's own version, which after a live update is NOT the version compiled
 * into the running bundle. Falls back to the bundle's value if the plugin is unavailable.
 */
async function getNativeVersionCode(): Promise<number> {
  try {
    const info = await CapApp.getInfo();
    const build = Number.parseInt(info.build, 10);
    return Number.isFinite(build) ? build : APP_CONFIG.versionCode;
  } catch {
    return APP_CONFIG.versionCode;
  }
}

const CHECK_TIMEOUT_MS = 8_000;

/** A failed, slow or non-200 check counts as "no update": it must never block the app. */
async function fetchJson<T>(url: string): Promise<T | null> {
  const response = await fetch(url, { signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
  return response.ok ? response.json() : null;
}

/** Checks for a live or store update once. `isAppRendered` gates notifyAppReady so a broken bundle can still roll back. */
export function useAppUpdater(isAppRendered: boolean) {
  const [ota, setOta] = useState<OtaUpdate | null>(null);
  const [nativeUpdate, setNativeUpdate] = useState<NativeUpdate | null>(null);

  const checkForUpdates = async () => {
    if (!Capacitor.isNativePlatform() || !UPDATES_ENABLED) return;

    const platform = Capacitor.getPlatform();
    const nativeVersion = await getNativeVersionCode();

    try {
      const result = await fetchJson<OtaResponse>(otaCheckUrl(platform, nativeVersion));
      if (!result) return;

      if (result.available && result.url) {
        setOta({
          versionName: result.versionName,
          downloadLink: result.url,
          checksum: result.checksum,
          versionCode: result.versionCode,
          timestamp: Date.now(),
          mandatory: result.mandatory === true,
        });
        return;
      }

      // No bundle we can run. If one exists but needs a newer binary, the only way
      // forward is a store update — a live update cannot carry native code.
      if (!result.nativeUpdateRequired) return;
    } catch (error) {
      console.error('Failed to check for updates:', error);
      return;
    }

    try {
      const result = await fetchJson<NativeResponse>(nativeCheckUrl(platform, nativeVersion));
      if (result?.available && (result.storeUrl || result.storeWebUrl)) {
        setNativeUpdate({
          versionName: result.versionName,
          versionCode: result.versionCode,
          storeUrl: result.storeUrl,
          storeWebUrl: result.storeWebUrl,
          mandatory: result.mandatory === true,
        });
      }
    } catch (error) {
      console.error('Failed to check for a native update:', error);
    }
  };

  useEffect(() => {
    // Check once on app mount, like getPlatformSettings — not on every foreground resume
    if (Capacitor.isNativePlatform()) checkForUpdates();
  }, []);

  useEffect(() => {
    // Without this capgo treats the bundle as broken and rolls it back at the next launch.
    if (isAppRendered && Capacitor.isNativePlatform()) CapacitorUpdater.notifyAppReady();
  }, [isAppRendered]);

  return { ota, nativeUpdate };
}
