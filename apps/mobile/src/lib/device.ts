import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

export const isWeb = Platform.OS === 'web';

export const haptic = {
  tap: () => !isWeb && Haptics.selectionAsync().catch(() => {}),
  success: () => !isWeb && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
};

/** Daily gentle reminder. Uses the user's chosen time. No-op on web. */
export async function scheduleReminder(hour: number, minute: number, name: string) {
  if (isWeb) return;
  const N = await import('expo-notifications');
  const perm = await N.requestPermissionsAsync();
  if (!perm.granted) return false;
  await N.cancelScheduledNotificationAsync('nightly').catch(() => {});
  await N.scheduleNotificationAsync({
    identifier: 'nightly',
    content: { title: '🪔 Your apps lock soon', body: `60 seconds: reflect, review, plan tomorrow, ${name}.` },
    trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour, minute },
  });
  return true;
}

/** A gentle ping when each planned block starts (every planned task). */
export async function scheduleTaskAlerts(tasks: { title: string; day: string; startMinute: number }[]) {
  if (isWeb) return;
  const N = await import('expo-notifications');
  const perm = await N.getPermissionsAsync();
  if (!perm.granted) return;
  for (const t of tasks) {
    const [y, m, d] = t.day.split('-').map(Number);
    const when = new Date(y, m - 1, d, Math.floor(t.startMinute / 60), t.startMinute % 60);
    if (when.getTime() <= Date.now()) continue;
    await N.scheduleNotificationAsync({
      content: { title: `⏰ Now: ${t.title}`, body: 'Your plan from last night. You’ve got this.' },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when },
    });
  }
}

export async function cancelReminder() {
  if (isWeb) return;
  const N = await import('expo-notifications');
  await N.cancelScheduledNotificationAsync('nightly').catch(() => {});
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
