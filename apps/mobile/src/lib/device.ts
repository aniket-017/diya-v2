import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export const isWeb = Platform.OS === 'web';

export const haptic = {
  tap: () => !isWeb && Haptics.selectionAsync().catch(() => {}),
  success: () => !isWeb && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};

// ───────────────────────── notifications ─────────────────────────
// Channels (Android shows these names in Settings → Notifications):
//   reminders: the nightly ritual + "finish Diya Lock" nudges (high, heads-up)
//   plan:      "Now: <task>" pings from last night's plan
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
  }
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
    if (s.reminder !== p.reminder || s.lock !== p.lock || s.ritualDays !== p.ritualDays || s.name !== p.name || s.onboarded !== p.onboarded) later();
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
