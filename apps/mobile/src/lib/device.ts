import { Linking, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export const isWeb = Platform.OS === 'web';

export const haptic = {
  tap: () => !isWeb && Haptics.selectionAsync().catch(() => {}),
  success: () => !isWeb && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};

// ───────────────────────── notifications ─────────────────────────
// Channels (Android shows these names in Settings → Notifications):
//   reminders: the nightly ritual + "finish Diya Lock" nudges (high, heads-up)
//   plan:      "Now: <task>" pings from last night's plan, and reminders jotted during the day
//   water:     drink-water reminders (own channel so it can be muted without muting the rest)
const ACCENT = '#FFB22C';
const NIGHTS_AHEAD = 7;
let setupDone = false;

async function notif() {
  return import('expo-notifications');
}

/** Call once at app start: foreground display + Android channels. */
export async function setupNotifications() {
  if (isWeb || setupDone) return;
  setupDone = true;
  const N = await notif();
  N.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync('reminders', {
      name: 'Nightly diya reminder',
      description: 'A gentle nudge before your apps lock, and setup reminders for Diya Lock.',
      importance: N.AndroidImportance.HIGH,
      lightColor: ACCENT,
      vibrationPattern: [0, 180, 120, 180],
      lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC,
      showBadge: false,
    }).catch(() => {});
    await N.setNotificationChannelAsync('plan', {
      name: 'Plan alerts',
      description: 'When a task you planned last night starts.',
      importance: N.AndroidImportance.DEFAULT,
      lightColor: ACCENT,
      vibrationPattern: [0, 120],
      lockscreenVisibility: N.AndroidNotificationVisibility.PRIVATE,
      showBadge: false,
    }).catch(() => {});
    await N.setNotificationChannelAsync('water', {
      name: 'Water reminders',
      description: 'A glass of water through the day. Stops once you reach your goal.',
      importance: N.AndroidImportance.DEFAULT,
      lightColor: '#5BC0F8',
      vibrationPattern: [0, 90],
      lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC,
      showBadge: false,
    }).catch(() => {});
  }
  // "Drank a glass" button on water reminders
  await N.setNotificationCategoryAsync('water', [
    { identifier: 'drank', buttonTitle: '💧 Drank a glass', options: { opensAppToForeground: true } },
    { identifier: 'later', buttonTitle: 'Later', options: { opensAppToForeground: false } },
  ]).catch(() => {});
}

// ───────────────────────── are notifications on? ─────────────────────────
export type NotifyState =
  | { kind: 'on' }
  /** never asked, or Android will still show its "Allow" dialog */
  | { kind: 'ask' }
  /** turned off for Diya: only the settings page can turn them on */
  | { kind: 'blocked' }
  /** Diya allowed, but a channel the user relies on was switched off */
  | { kind: 'muted'; channel: string; name: string };

const KEY_CHANNELS: [string, string][] = [
  ['reminders', 'Nightly diya reminder'],
  ['plan', 'Plan alerts'],
  ['water', 'Water reminders'],
];

export async function notifyState(): Promise<NotifyState> {
  if (isWeb) return { kind: 'on' };
  const N = await notif();
  const p = await N.getPermissionsAsync().catch(() => null);
  if (!p) return { kind: 'on' };
  if (!p.granted) return p.canAskAgain ? { kind: 'ask' } : { kind: 'blocked' };
  if (Platform.OS === 'android') {
    const { useStore } = await import('./store');
    const st = useStore.getState();
    for (const [id, name] of KEY_CHANNELS) {
      if (id === 'water' && !st.water.on) continue;
      if (id === 'reminders' && !st.reminder) continue;
      const ch = await N.getNotificationChannelAsync(id).catch(() => null);
      if (ch && ch.importance === N.AndroidImportance.NONE) return { kind: 'muted', channel: id, name };
    }
  }
  return { kind: 'on' };
}

/** Diya's own notification page in Android settings (or one channel's page); app settings as fallback. */
export async function openNotificationSettings(channel?: string) {
  if (isWeb) return;
  if (Platform.OS === 'android') {
    const { applicationId } = await import('expo-application');
    const pkg = applicationId ?? 'app.diya.diary';
    try {
      if (channel)
        await Linking.sendIntent('android.settings.CHANNEL_NOTIFICATION_SETTINGS', [
          { key: 'android.provider.extra.APP_PACKAGE', value: pkg },
          { key: 'android.provider.extra.CHANNEL_ID', value: channel },
        ]);
      else await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [{ key: 'android.provider.extra.APP_PACKAGE', value: pkg }]);
      return;
    } catch {}
  }
  await Linking.openSettings().catch(() => {});
}

/**
 * One tap "turn reminders on": the system dialog when Android still allows it,
 * otherwise Diya's notification settings. Returns true when they're on right away.
 */
export async function turnOnNotifications(): Promise<boolean> {
  const st = await notifyState();
  if (st.kind === 'on') return true;
  if (st.kind === 'ask') {
    const ok = await ensureNotificationPermission(true);
    if (ok) {
      syncNotifications().catch(() => {});
      return true;
    }
    if ((await notifyState()).kind === 'ask') return false; // "Don't allow" once: Android asks again later
  }
  const now = await notifyState();
  await openNotificationSettings(now.kind === 'muted' ? now.channel : undefined);
  return false;
}

/** Ask for notification permission (Android 13+ / iOS). Returns whether we may notify. */
export async function ensureNotificationPermission(ask = true): Promise<boolean> {
  if (isWeb) return false;
  const N = await notif();
  const cur = await N.getPermissionsAsync();
  if (cur.granted) return true;
  if (!ask || !cur.canAskAgain) return false;
  const r = await N.requestPermissionsAsync();
  return r.granted;
}

function at(day: string, minute: number) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, Math.floor(minute / 60), minute % 60);
}

async function cancelPrefix(prefix: string) {
  const N = await notif();
  const all = await N.getAllScheduledNotificationsAsync().catch(() => []);
  await Promise.all(all.filter((n) => n.identifier.startsWith(prefix)).map((n) => N.cancelScheduledNotificationAsync(n.identifier).catch(() => {})));
}

/**
 * Re-plan the nightly reminders for the next week from the current state:
 * skips nights whose ritual is already done, mentions the locked apps when the lock is ready,
 * and adds a "finish Diya Lock" nudge on the next nights while the lock isn't set up.
 */
export async function syncNotifications(opts: { ask?: boolean } = {}) {
  if (isWeb) return;
  const [{ useStore }, { lockHealth, lockSupported, native }, core] = await Promise.all([import('./store'), import('./lock'), import('@diya/core')]);
  const s = useStore.getState();
  if (!s.onboarded) return;
  await setupNotifications();
  if (!(await ensureNotificationPermission(!!opts.ask))) return;
  const N = await notif();
  await N.cancelScheduledNotificationAsync('nightly').catch(() => {}); // old daily trigger from v0.1
  await cancelPrefix('nightly-');
  await cancelPrefix('locksetup-');
  await syncWater();

  const health = lockHealth(lockSupported ? !!native?.isServiceEnabled() : false);
  const today = core.ritualDay(new Date(), s.lock.dayStartMinute);
  const night = s.lock.nightMinute;
  const apps = s.lock.apps.map((a) => a.label);
  const appText = apps.length === 1 ? apps[0] : apps.length === 2 ? `${apps[0]} and ${apps[1]}` : apps.length ? `${apps[0]}, ${apps[1]} and ${apps.length - 2} more` : '';
  const first = s.name ? `, ${s.name}` : '';

  for (let i = 0; i < NIGHTS_AHEAD; i++) {
    const day = core.addDays(today, i);
    if (s.reminder && !s.ritualDays.includes(day)) {
      const when = at(day, s.reminder.hour * 60 + s.reminder.minute);
      if (when.getTime() > Date.now() + 30_000)
        await N.scheduleNotificationAsync({
          identifier: `nightly-${day}`,
          content: {
            title: `Time to light your diya${first}`,
            body: health.ready
              ? `${appText} lock at ${core.minuteLabel(night)}. 60 seconds: reflect, review, plan tomorrow.`
              : 'Take 60 seconds: reflect on today, review it and plan tomorrow.',
            data: { url: '/ritual' },
            color: ACCENT,
            priority: N.AndroidNotificationPriority.HIGH,
          },
          trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'reminders' },
        });
    }
    // Lock not finished on an Android build: a reminder on the next 3 evenings, an hour before lock time.
    if (lockSupported && !health.ready && i < 3) {
      const when = at(day, Math.max(18 * 60, night - 60));
      if (when.getTime() > Date.now() + 30_000) {
        const left = 3 - health.doneCount;
        await N.scheduleNotificationAsync({
          identifier: `locksetup-${day}`,
          content: {
            title: 'Your apps aren’t locked yet',
            body: `${left} quick ${left === 1 ? 'step' : 'steps'} left so ${appText || 'Instagram & co.'} rest tonight. Tap to finish Diya Lock.`,
            data: { url: '/lock-setup' },
            color: ACCENT,
          },
          trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'reminders' },
        });
      }
    }
  }
}

const WATER_DAYS_AHEAD = 4;

/** Water reminders for the next few days; today's skip once the goal is met or right after a glass. */
async function syncWater() {
  const [{ useStore }, core] = await Promise.all([import('./store'), import('@diya/core')]);
  const s = useStore.getState();
  const N = await notif();
  await cancelPrefix('water-');
  if (!s.water.on) return;
  const today = core.dayKey();
  const slots = core.waterSlots(s.water);
  for (let i = 0; i < WATER_DAYS_AHEAD; i++) {
    const day = core.addDays(today, i);
    const glasses = s.waterLog[day] ?? [];
    const list = i === 0 ? core.waterSlotsLeft(s.water, glasses, Date.now()) : slots;
    for (const m of list) {
      const when = at(day, m);
      if (when.getTime() <= Date.now() + 30_000) continue;
      const msg = core.waterMessage(s.water, slots.indexOf(m) + i, i === 0 ? glasses.length : undefined);
      await N.scheduleNotificationAsync({
        identifier: `water-${day}-${m}`,
        content: { ...msg, data: { url: '/water', day }, color: '#5BC0F8', categoryIdentifier: 'water' },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'water' },
      });
    }
  }
}

/** Keep notifications in step with the diary: call once after hydration. Returns an unsubscribe. */
export function startNotificationSync(subscribe: (fn: (s: any, p: any) => void) => () => void) {
  if (isWeb) return () => {};
  let t: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(t);
    t = setTimeout(() => syncNotifications().catch(() => {}), 800);
  };
  later();
  const un = subscribe((s, p) => {
    if (s.water !== p.water || s.waterLog !== p.waterLog || s.reminder !== p.reminder || s.lock !== p.lock || s.ritualDays !== p.ritualDays || s.name !== p.name || s.onboarded !== p.onboarded) later();
  });
  return () => {
    clearTimeout(t);
    un();
  };
}

/** Turn the nightly reminder on (asks for permission). */
export async function scheduleReminder(_hour?: number, _minute?: number, _name?: string) {
  if (isWeb) return;
  if (!(await ensureNotificationPermission(true))) return false;
  await syncNotifications();
  return true;
}

export async function cancelReminder() {
  if (isWeb) return;
  await syncNotifications();
}

/** A gentle ping when each planned block starts (every planned task). */
export async function scheduleTaskAlerts(tasks: { title: string; day: string; startMinute: number; durationMin?: number }[]) {
  if (isWeb) return;
  const N = await notif();
  if (!(await ensureNotificationPermission(false))) return;
  await setupNotifications();
  const { minuteLabel } = await import('@diya/core');
  for (const t of tasks) {
    const when = at(t.day, t.startMinute);
    if (when.getTime() <= Date.now()) continue;
    const range = t.durationMin ? `${minuteLabel(t.startMinute)}–${minuteLabel(t.startMinute + t.durationMin)}` : minuteLabel(t.startMinute);
    await N.scheduleNotificationAsync({
      content: { title: `Now: ${t.title}`, body: `${range} · you planned this last night. You’ve got this.`, data: { url: '/' }, color: ACCENT },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'plan' },
    });
  }
}

/** Open the screen a tapped notification points to (cold start and while running). */
export function startNotificationRouting(go: (url: string) => void) {
  if (isWeb) return () => {};
  let sub: { remove(): void } | undefined;
  let alive = true;
  const seen = new Set<string>();
  const handle = (r: any) => {
    const id = r?.notification?.request?.identifier;
    const url = r?.notification?.request?.content?.data?.url;
    const action = r?.actionIdentifier;
    if (action === 'drank' || action === 'later') {
      if (id && seen.has(id)) return;
      if (id) seen.add(id);
      notif().then((N) => id && N.dismissNotificationAsync(id).catch(() => {}));
      if (action === 'drank')
        Promise.all([import('./store'), import('@diya/core')]).then(([{ useStore }, core]) => {
          useStore.getState().drinkWater(core.dayKey());
          haptic.success();
        });
      return;
    }
    if (!url || typeof url !== 'string' || (id && seen.has(id))) return;
    if (id) seen.add(id);
    go(url);
  };
  notif().then(async (N) => {
    if (!alive) return;
    handle(await N.getLastNotificationResponseAsync().catch(() => null));
    sub = N.addNotificationResponseReceivedListener(handle);
  });
  return () => {
    alive = false;
    sub?.remove();
  };
}

export async function biometricUnlock(): Promise<boolean> {
  if (isWeb) return true;
  const LA = await import('expo-local-authentication');
  const has = await LA.hasHardwareAsync();
  const enrolled = await LA.isEnrolledAsync();
  if (!has || !enrolled) return true; // nothing to check against: let the user in
  const r = await LA.authenticateAsync({ promptMessage: 'Unlock your diary' });
  return r.success;
}

/** A reminder jotted during the day ("call the bank at 4") → one notification at that time. */
export async function scheduleNoteReminder(n: { id: string; text: string; day: string; remindMinute?: number }): Promise<'ok' | 'off' | 'skip'> {
  if (isWeb || n.remindMinute === undefined) return 'skip';
  const when = at(n.day, n.remindMinute);
  if (when.getTime() <= Date.now() + 15_000) return 'skip';
  if (!(await ensureNotificationPermission(true))) return 'off';
  await setupNotifications();
  const N = await notif();
  await N.cancelScheduledNotificationAsync(`note-${n.id}`).catch(() => {});
  await N.scheduleNotificationAsync({
    identifier: `note-${n.id}`,
    content: { title: n.text, body: 'Your reminder from Diya. Tap to tick it off.', data: { url: '/' }, color: ACCENT },
    trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'plan' },
  });
  return 'ok';
}

export async function cancelNoteReminder(id: string) {
  if (isWeb) return;
  const N = await notif();
  await N.cancelScheduledNotificationAsync(`note-${id}`).catch(() => {});
}
