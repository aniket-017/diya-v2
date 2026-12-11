import { requireOptionalNativeModule } from 'expo';
import { Linking, Platform } from 'react-native';
import { create } from 'zustand';

import { api, type StoreVersion } from './api';
import { useStore } from './store';

/**
 * Two kinds of updates, both announced with a friendly popup when the app opens:
 *  - store: a new build on Google Play (from the server's app-version.json). Below minBuild = must update.
 *  - ota:   an instant update (Expo Updates): new screens/fixes downloaded in the background,
 *           ready after a quick restart. No Play Store needed.
 */
export type UpdateOffer =
  | { kind: 'store'; version: string; build: number; notes: string[]; url: string; force: boolean }
  | { kind: 'ota' };

type UpdatesMod = typeof import('expo-updates');
type AppMod = typeof import('expo-application');
let Updates: UpdatesMod | null = null;
let App: AppMod | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    if (requireOptionalNativeModule('ExpoUpdates')) Updates = require('expo-updates');
  } catch {}
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    if (requireOptionalNativeModule('ExpoApplication')) App = require('expo-application');
  } catch {}
}

const PKG = 'app.diya.diary';
const STORE_EVERY_MS = 6 * 60 * 60 * 1000;
const OTA_EVERY_MS = 30 * 60 * 1000;
/** "Later" hides the popup for this version for 3 days */
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

/** This install's build number (Android versionCode). 0 when unknown (web / Expo Go). */
export function currentBuild(): number {
  return Number(App?.nativeBuildVersion ?? 0) || 0;
}
export function currentVersion(): string {
  return App?.nativeApplicationVersion ?? '';
}

/** Which popup is showing, so other sheets (Diya Lock reminder) wait their turn. */
export const useUpdateUi = create<{ offer: UpdateOffer | null; set: (o: UpdateOffer | null) => void }>((set) => ({
  offer: null,
  set: (offer) => set({ offer }),
}));

let lastStore = 0;
let lastOta = 0;
let otaReady = false;

async function checkStore(manual = false): Promise<UpdateOffer | null> {
  if (Platform.OS !== 'android' || (!manual && Date.now() - lastStore < STORE_EVERY_MS)) return null;
  lastStore = Date.now();
  const build = currentBuild();
  if (!build) return null;
  const v: StoreVersion | null | undefined = (await api.appVersion())?.android;
  if (!v || !(v.latestBuild > build)) return null;
  const force = v.minBuild > build;
  const snooze = useStore.getState().updateSnooze;
  if (!manual && !force && snooze && snooze.build === v.latestBuild && Date.now() < snooze.until) return null;
  return { kind: 'store', version: v.latestVersion, build: v.latestBuild, notes: v.notes ?? [], url: v.storeUrl, force };
}

async function checkOta(manual = false): Promise<UpdateOffer | null> {
  if (!Updates?.isEnabled || __DEV__) return null;
  if (otaReady) return { kind: 'ota' };
  if (!manual && Date.now() - lastOta < OTA_EVERY_MS) return null;
  lastOta = Date.now();
  try {
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) return null;
    const f = await Updates.fetchUpdateAsync();
    if (!f.isNew) return null;
    otaReady = true;
    return { kind: 'ota' };
  } catch {
    return null;
  }
}

/** Run both checks; the store update (bigger) wins if both exist. `manual` = the user tapped "Check for updates". */
export async function checkForUpdates(manual = false): Promise<UpdateOffer | null> {
  const [store, ota] = await Promise.all([checkStore(manual).catch(() => null), checkOta(manual).catch(() => null)]);
  return store ?? ota;
}

export function snoozeUpdate(build: number) {
  useStore.getState().setUpdateSnooze({ build, until: Date.now() + SNOOZE_MS });
}

/** Play Store app page (falls back to the web page / given URL). */
export async function openStore(url?: string) {
  try {
    await Linking.openURL(`market://details?id=${PKG}`);
  } catch {
    await Linking.openURL(url || `https://play.google.com/store/apps/details?id=${PKG}`).catch(() => {});
  }
}

/** Restart into the downloaded instant update. */
export async function applyOta() {
  try {
    await Updates?.reloadAsync();
  } catch {}
}
