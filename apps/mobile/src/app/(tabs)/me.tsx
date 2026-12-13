import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Share, StyleSheet, Switch, View } from 'react-native';
import { activeGoals, minuteLabel } from '@diya/core';

import { Card, Screen, T } from '@/components/ui';
import { img } from '@/lib/assets';
import { api, SITE_URL } from '@/lib/api';
import { useNotifyState } from '@/components/notify-card';
import { cancelReminder, haptic, scheduleReminder, turnOnNotifications } from '@/lib/device';
import { useToday } from '@/lib/derived';
import { deviceVoiceLang, voiceLangLabel } from '@/lib/languages';
import { deleteAllPhotos } from '@/lib/photos';
import { checkForUpdates, currentBuild, currentVersion, useUpdateUi } from '@/lib/updates';
import { useStore } from '@/lib/store';
import { C, F } from '@/theme';

export default function Me() {
  const s = useStore();
  const t = useToday();
  // nightly reminder 15 minutes before the lock
  const reminderMin = s.lock.nightMinute - 15;
  const { state: notify, refresh: refreshNotify } = useNotifyState();
  const [accountId, setAccountId] = useState<string | null>(null);
  useEffect(() => {
    api.accountId().then(setAccountId);
  }, [s.pair]);
  const openSite = (path: string) => WebBrowser.openBrowserAsync(`${SITE_URL}${path}`).catch(() => {});

  const confirmReset = () => {
    const go = () => {
      api.deleteAccount().catch(() => {});
      deleteAllPhotos();
      s.reset();
    };
    if (Platform.OS === 'web') go();
    else
      Alert.alert('Erase everything?', 'This deletes all your diary lines, photos, goals and plans on this phone, and your account on the Diya server. It can’t be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Erase', style: 'destructive', onPress: go },
      ]);
  };

  return (
    <Screen>
      <View style={styles.profile}>
        <Image source={img.content} style={{ width: 76, height: 76 }} contentFit="contain" />
        <View style={{ flex: 1 }}>
          <T v="title">{s.name}</T>
          <T v="caption">
            {t.totalDays} nights lit · {t.streak}-night streak
          </T>
        </View>
      </View>

      <T v="label" style={styles.section}>
        Goals
      </T>
      <Card style={styles.group}>
        <Row
          icon="flag-outline"
          title={activeGoals(s.goals).length ? activeGoals(s.goals).map((g) => g.title).join('  ·  ') : 'Set your goals'}
          sub="Short-term and long-term · link tasks, get next steps"
          onPress={() => router.push('/goals')}
          chevron
        />
      </Card>

      <T v="label" style={styles.section}>
        Diya Lock
      </T>
      <Card style={styles.group}>
        <Row
          icon="lock-closed-outline"
          title={s.lock.enabled ? `On · ${s.lock.apps.length} apps · from ${minuteLabel(s.lock.nightMinute)}` : 'Off'}
          sub="Apps rest until you light your diya"
          onPress={() => router.push('/lock-setup')}
          chevron
        />
      </Card>

      <T v="label" style={styles.section}>
        Reminders
      </T>
      <Card style={styles.group}>
        <Row icon="moon-outline" title="Nightly ritual reminder" sub={s.reminder ? `${minuteLabel(reminderMin)}, 15 min before the lock` : 'Off'}>
          <Switch
            value={!!s.reminder}
            onValueChange={async (on) => {
              if (on) {
                s.setReminder({ hour: Math.floor(reminderMin / 60), minute: reminderMin % 60 });
                await scheduleReminder(Math.floor(reminderMin / 60), reminderMin % 60, s.name);
              } else {
                s.setReminder(null);
                await cancelReminder();
              }
            }}
            trackColor={{ true: C.flame, false: 'rgba(255,255,255,0.15)' }}
            thumbColor="#fff"
          />
        </Row>
        <Row icon="alarm-outline" title="Nudge when a task starts" sub="At the time you planned">
          <Switch value={s.taskAlerts} onValueChange={s.setTaskAlerts} trackColor={{ true: C.flame, false: 'rgba(255,255,255,0.15)' }} thumbColor="#fff" />
        </Row>
        <Row
          icon="water-outline"
          title="Water reminders"
          sub={s.water.on ? `Every ${s.water.every % 60 ? `${Math.floor(s.water.every / 60)}½` : s.water.every / 60} h, ${minuteLabel(s.water.from)} – ${minuteLabel(s.water.to)} · goal ${s.water.goal}` : 'Off'}
          onPress={() => router.push('/water')}
          chevron
        />
        {notify && notify.kind !== 'on' ? (
          <Row
            icon="notifications-off-outline"
            title={notify.kind === 'muted' ? `“${notify.name}” are muted` : 'Notifications are off'}
            sub="Tap to turn them on. Reminders can’t reach you"
            onPress={async () => {
              await turnOnNotifications();
              refreshNotify();
            }}
            chevron
          />
        ) : null}
      </Card>

      <T v="label" style={styles.section}>
        AI assist
      </T>
      <Card style={styles.group}>
        <Row
          icon="sparkles-outline"
          title="AI assist (Lau)"
          sub={
            api.enabled()
              ? 'Speak your plan, tidy voice notes, replies & weekly coach. Text is processed, never stored or used for training.'
              : 'Turns on once the Diya server is connected. Offline, Diya still parses spoken plans on your phone.'
          }
        >
          <Switch
            value={s.aiEnabled}
            onValueChange={(on) => {
              if (!on) return s.setAiEnabled(false);
              const go = () => s.setAiEnabled(true);
              if (Platform.OS === 'web') return go();
              Alert.alert(
                'Turn on AI assist?',
                'When you use an AI feature, that text is sent securely to Diya’s server and Google Gemini to process, then discarded. It is never stored and never used to train AI. Everything else stays on your phone.',
                [
                  { text: 'Not now', style: 'cancel' },
                  { text: 'Turn on', onPress: go },
                ],
              );
            }}
            trackColor={{ true: C.flame, false: 'rgba(255,255,255,0.15)' }}
            thumbColor="#fff"
          />
        </Row>
      </Card>

      <T v="label" style={styles.section}>
        Your diary
      </T>
      <Card style={styles.group}>
        <Row icon="print-outline" title="Print or save your diary" sub="A page, a range of dates, or everything, as a PDF" onPress={() => router.push('/print')} chevron />
      </Card>

      <T v="label" style={styles.section}>
        Voice
      </T>
      <Card style={styles.group}>
        <Row
          icon="mic-outline"
          title="Voice language"
          sub={s.voiceLang ? voiceLangLabel(s.voiceLang) : `Automatic · ${voiceLangLabel(deviceVoiceLang())}`}
          onPress={() => router.push('/voice-language')}
          chevron
        />
      </Card>

      <T v="label" style={styles.section}>
        Privacy
      </T>
      <Card style={styles.group}>
        <Row icon="finger-print" title="Lock Diya itself" sub="Fingerprint / Face / PIN">
          <Switch value={s.appLock} onValueChange={s.setAppLock} trackColor={{ true: C.flame, false: 'rgba(255,255,255,0.15)' }} thumbColor="#fff" />
        </Row>
        <Row
          icon="shield-checkmark-outline"
          title="Your diary stays on this phone"
          sub={s.aiEnabled ? 'Only text you send to an AI feature leaves it, and it’s never stored.' : 'No one else can read it. Ever.'}
        />
      </Card>

      <T v="label" style={styles.section}>
        Optional
      </T>
      <Card style={styles.group}>
        <Row
          icon="people-outline"
          title={s.pair ? `Buddy: ${s.pair.friend.name}` : 'Accountability buddy'}
          sub="Shares only whether you lit your diya"
          onPress={() => router.push('/buddy')}
          chevron
        />
      </Card>

      <T v="label" style={styles.section}>
        {'Help & legal'}
      </T>
      <Card style={styles.group}>
        <Row icon="help-buoy-outline" title="Help & support" onPress={() => openSite('/support')} chevron />
        <Row icon="document-lock-outline" title="Privacy policy" onPress={() => openSite('/privacy')} chevron />
        <Row icon="document-text-outline" title="Terms of use" onPress={() => openSite('/terms')} chevron />
        <Row
          icon="cloud-download-outline"
          title="Check for updates"
          sub={`Version ${currentVersion() || '0.1'}${currentBuild() ? ` (build ${currentBuild()})` : ''}`}
          onPress={async () => {
            haptic.tap();
            const o = await checkForUpdates(true);
            if (o) useUpdateUi.getState().set(o);
            else Alert.alert('You’re up to date ✨', 'This is the newest Diya.');
          }}
        />
        {accountId && (
          <Row
            icon="key-outline"
            title="Account ID"
            sub={`${accountId.slice(0, 8)}…  ·  tap to share with support`}
            onPress={() => Share.share({ message: `My Diya account ID: ${accountId}` }).catch(() => {})}
          />
        )}
      </Card>

      <Pressable onPress={confirmReset} style={{ alignSelf: 'center', marginTop: 28, padding: 8 }}>
        <T v="caption" style={{ color: '#FF9C8A' }}>
          Erase all data on this device
        </T>
      </Pressable>
      <T v="caption" style={{ textAlign: 'center', color: C.dim, marginTop: 6 }}>
        Diya{currentVersion() ? ` v${currentVersion()}` : ''} · Light your diya. Unlock your day.
      </T>
    </Screen>
  );
}

function Row({
  icon,
  title,
  sub,
  children,
  onPress,
  chevron,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  sub?: string;
  children?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
}) {
  const body = (
    <View style={styles.row}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={19} color={C.flame} />
      </View>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.medium, fontSize: 15, color: C.text }}>{title}</T>
        {sub ? (
          <T v="caption" style={{ fontSize: 12.5, marginTop: 1 }}>
            {sub}
          </T>
        ) : null}
      </View>
      {children}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={C.dim} /> : null}
    </View>
  );
  return onPress ? <Pressable onPress={onPress}>{body}</Pressable> : body;
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 4 },
  section: { marginTop: 26, marginBottom: 10 },
  group: { padding: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: 'rgba(255,178,44,0.1)', alignItems: 'center', justifyContent: 'center' },
});
