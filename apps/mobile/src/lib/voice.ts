import { requireOptionalNativeModule } from 'expo';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform, ToastAndroid } from 'react-native';

import { api } from './api';
import { deviceVoiceLang } from './languages';
import { useStore } from './store';

type SpeechMod = typeof import('expo-speech-recognition');
type AudioMod = typeof import('expo-audio');

/** null in Expo Go / builds without the native module linked. */
let Speech: SpeechMod['ExpoSpeechRecognitionModule'] | null = null;
let useSpeechRecognitionEvent: SpeechMod['useSpeechRecognitionEvent'] = (() => {}) as SpeechMod['useSpeechRecognitionEvent'];

// Probe the native binary first. Requiring `expo-speech-recognition` always throws
// if ExpoSpeechRecognition isn't linked (Expo Go / outdated dev client).
if (Platform.OS === 'web' || requireOptionalNativeModule('ExpoSpeechRecognition')) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition') as SpeechMod;
    Speech = mod.ExpoSpeechRecognitionModule;
    useSpeechRecognitionEvent = mod.useSpeechRecognitionEvent;
  } catch {}
}

/** Recorder for phones with no speech service (sent to the Diya server to write down). */
let Audio: AudioMod | null = null;
if (Platform.OS !== 'web' && requireOptionalNativeModule('ExpoAudio')) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Audio = require('expo-audio') as AudioMod;
  } catch {}
}
const useRecorder: (o: any) => any = Audio ? Audio.useAudioRecorder : () => null;

const GOOGLE = 'com.google.android.googlequicksearchbox';
const MAX_RECORD_MS = 120_000;
const androidSdk = Platform.OS === 'android' ? Number(Platform.Version) || 0 : 0;
/** Android before 13 can't do continuous recognition: we restart it after each pause instead. */
const nativeContinuous = Platform.OS !== 'android' || androidSdk >= 33;

const REC_OPTIONS = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  android: { extension: '.aac', outputFormat: 'aac_adts', audioEncoder: 'aac' },
  ios: { outputFormat: 'aac ', audioQuality: 64, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
};

/** Can this phone do voice typing at all (built-in service, or the Diya-server fallback)? */
export function voiceSupport(): 'native' | 'cloud' | 'none' {
  if (nativeAvailable()) return 'native';
  if (Audio && api.enabled()) return 'cloud';
  return 'none';
}

function nativeAvailable(): boolean {
  if (!Speech) return false;
  try {
    if (!Speech.isRecognitionAvailable()) return false;
    if (Platform.OS === 'android') return Speech.getSpeechRecognitionServices().length > 0;
    return true;
  } catch {
    return false;
  }
}

/** Errors where another try (other service / language / the server) can still work. */
const RECOVERABLE = new Set(['service-not-allowed', 'client', 'busy', 'network', 'server', 'bad-grammar', 'interrupted', 'language-not-supported', 'unknown']);

/**
 * Voice typing that works on every phone:
 * 1. The phone's speech service (Google's when installed: most accurate, handles Indian accents).
 *    Live words come in as you speak; on Android < 13 it restarts itself after pauses.
 * 2. If that service is missing or keeps failing, it records a short clip and the Diya server
 *    writes it down (asked once; audio is never stored).
 *
 * Language: the one picked in Me → Voice language, else the phone's language (Indian English in India).
 */
export function useVoice(onFinal: (text: string) => void, langOverride?: string) {
  const chosen = useStore((s) => s.voiceLang);
  const lang = langOverride ?? chosen ?? deviceVoiceLang();
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** the microphone permission is off: the button turns into a one-tap “Allow microphone” */
  const [micBlocked, setMicBlocked] = useState(false);

  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  // native session state
  const want = useRef(false); // the user wants to be listening
  const mode = useRef<'native' | 'cloud' | null>(null);
  const tries = useRef({ noPkg: false, enUS: false });
  const emptyRestarts = useRef(0);
  const restarting = useRef(false);
  const failures = useRef(0); // native failures this screen; after 2 we go straight to the server
  const pendingRetry = useRef<null | (() => void)>(null);

  const recorder = useRecorder(REC_OPTIONS);
  const recTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const finish = useCallback((msg?: string | null) => {
    want.current = false;
    mode.current = null;
    restarting.current = false;
    pendingRetry.current = null;
    setListening(false);
    setPartial('');
    if (msg) setError(msg);
  }, []);

  const startNative = useCallback(
    (useLang: string, usePkg: boolean) => {
      if (!Speech) return;
      let pkg: string | undefined;
      if (usePkg && Platform.OS === 'android') {
        try {
          pkg = Speech.getSpeechRecognitionServices().includes(GOOGLE) ? GOOGLE : undefined;
        } catch {}
      }
      Speech.start({
        lang: useLang,
        interimResults: true,
        continuous: nativeContinuous,
        addsPunctuation: true,
        maxAlternatives: 1,
        // the user's own words (goals, tasks, name) so names and jargon come out right
        contextualStrings: voiceHints(),
        requiresOnDeviceRecognition: false,
        androidRecognitionServicePackage: pkg,
        androidIntentOptions: {
          EXTRA_LANGUAGE_MODEL: 'free_form',
          // don't cut people off mid-thought
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 2500,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 2000,
          EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS: 3000,
          EXTRA_MASK_OFFENSIVE_WORDS: false,
        },
        iosTaskHint: 'dictation',
      });
    },
    [],
  );

  /* ---------- server fallback: record → /v1/hear ---------- */
  const startCloud = useCallback(async () => {
    if (!Audio || !recorder || !api.enabled()) {
      finish(
        Platform.OS === 'android'
          ? 'This phone has no voice typing service. Install or update the “Google” app from the Play Store, then try again.'
          : 'Voice typing isn’t available on this device.',
      );
      return;
    }
    if (!useStore.getState().voiceCloudOk) {
      const ok = await new Promise<boolean>((res) =>
        Alert.alert(
          'Let Diya listen for you?',
          'This phone has no built-in voice typing. Diya can send this short recording to its server to write it down. The audio is never stored.',
          [
            { text: 'Not now', style: 'cancel', onPress: () => res(false) },
            { text: 'Allow', onPress: () => res(true) },
          ],
          { cancelable: true, onDismiss: () => res(false) },
        ),
      );
      if (!ok) return finish(null);
      useStore.getState().setVoiceCloudOk(true);
    }
    try {
      const perm = await Audio.requestRecordingPermissionsAsync();
      if (!perm.granted) return (finish(null), setMicBlocked(true));
      await Audio.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      mode.current = 'cloud';
      want.current = true;
      setListening(true);
      clearTimeout(recTimer.current);
      recTimer.current = setTimeout(() => stopCloudRef.current(), MAX_RECORD_MS);
    } catch {
      finish('The microphone is busy. Close other apps using it (calls, recorders) and try again.');
    }
  }, [recorder, finish]);

  const stopCloud = useCallback(async () => {
    if (mode.current !== 'cloud' || !recorder || !Audio) return;
    clearTimeout(recTimer.current);
    mode.current = null;
    want.current = false;
    setListening(false);
    setBusy(true);
    let uri: string | null = null;
    try {
      await recorder.stop();
      uri = recorder.uri;
      await Audio.setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (!uri) throw new Error('no audio');
      const { File } = await import('expo-file-system');
      const file = new File(uri);
      const audio = await file.base64();
      const mime = Platform.OS === 'android' ? 'audio/aac' : 'audio/mp4';
      const r = await api.hear(audio, mime, lang, voiceHints());
      if (r?.text?.trim()) onFinalRef.current(r.text.trim());
      else setError('Didn’t catch anything. Try again, a little closer to the mic.');
      try {
        file.delete();
      } catch {}
    } catch {
      setError('Couldn’t write that down. Check your internet and try again.');
    } finally {
      setBusy(false);
      setPartial('');
    }
  }, [recorder, lang]);
  const stopCloudRef = useRef(stopCloud);
  stopCloudRef.current = stopCloud;

  /* ---------- native events ---------- */
  useSpeechRecognitionEvent('start', () => {
    if (mode.current === 'native') setListening(true);
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (mode.current !== 'native') return;
    const text = e.results[0]?.transcript ?? '';
    if (e.isFinal) {
      if (text.trim()) {
        emptyRestarts.current = 0;
        failures.current = 0;
        onFinalRef.current(text.trim());
      }
      setPartial('');
    } else setPartial(text);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (mode.current !== 'native') return;
    const code = e.error as string;
    if (code === 'aborted') return;
    if (code === 'no-speech' || code === 'speech-timeout') {
      emptyRestarts.current++;
      return; // 'end' follows; it restarts while the user still wants to talk
    }
    if (code === 'not-allowed') return (finish(null), setMicBlocked(true));
    if (code === 'audio-capture') return finish('Another app is using the microphone. Close it and try again.');
    // try another way after this session ends
    const t = tries.current;
    if (code === 'language-not-supported' && !t.enUS && !lang.startsWith('en-US')) {
      t.enUS = true;
      pendingRetry.current = () => startNative('en-US', !t.noPkg);
    } else if (RECOVERABLE.has(code) && !t.noPkg && Platform.OS === 'android') {
      t.noPkg = true;
      pendingRetry.current = () => startNative(t.enUS ? 'en-US' : lang, false);
    } else {
      failures.current++;
      pendingRetry.current = () => {
        mode.current = null;
        startCloud();
      };
    }
    restarting.current = true;
  });
  useSpeechRecognitionEvent('end', () => {
    if (mode.current !== 'native') return;
    if (restarting.current && pendingRetry.current) {
      const go = pendingRetry.current;
      pendingRetry.current = null;
      restarting.current = false;
      setTimeout(go, 250);
      return;
    }
    // Ended by a pause (older Android, or the service gave up): keep listening while the user wants to.
    if (want.current && emptyRestarts.current < 3) {
      setTimeout(() => {
        if (want.current && mode.current === 'native') {
          try {
            startNative(tries.current.enUS ? 'en-US' : lang, !tries.current.noPkg);
          } catch {
            finish(null);
          }
        }
      }, 200);
      return;
    }
    finish(null);
  });

  useEffect(
    () => () => {
      // leaving the screen: stop everything
      want.current = false;
      clearTimeout(recTimer.current);
      try {
        if (mode.current === 'native') Speech?.abort();
        if (mode.current === 'cloud') recorder?.stop();
      } catch {}
    },
    [recorder],
  );

  const start = useCallback(async () => {
    setError(null);
    if (busy || mode.current) return;
    tries.current = { noPkg: false, enUS: false };
    emptyRestarts.current = 0;
    if (!nativeAvailable() || failures.current >= 2) {
      if (Platform.OS === 'web') return setError('Voice typing isn’t supported in this browser. Try Chrome.');
      if (!Speech && !Audio) return setError('Voice needs the Diya app build (not Expo Go).');
      return startCloud();
    }
    try {
      const perm = await Speech!.requestPermissionsAsync();
      if (!perm.granted) return setMicBlocked(true);
      mode.current = 'native';
      want.current = true;
      setListening(true);
      startNative(lang, true);
    } catch {
      failures.current++;
      mode.current = null;
      startCloud();
    }
  }, [busy, lang, startNative, startCloud]);

  const micPerms = useCallback(async (ask: boolean) => {
    const mod: any = Speech ?? (Audio ? { requestPermissionsAsync: Audio.requestRecordingPermissionsAsync, getPermissionsAsync: Audio.getRecordingPermissionsAsync } : null);
    if (!mod) return { granted: false, canAskAgain: false };
    return ask ? mod.requestPermissionsAsync() : mod.getPermissionsAsync();
  }, []);

  /** One tap: ask again, or (if Android won't ask any more) open Diya's settings page with a hint. */
  const fixMic = useCallback(async () => {
    const p = await micPerms(true).catch(() => ({ granted: false, canAskAgain: false }));
    if (p.granted) {
      setMicBlocked(false);
      setError(null);
      start();
      return;
    }
    if (Platform.OS === 'android') ToastAndroid.show('Tap Permissions → Microphone → Allow', ToastAndroid.LONG);
    Linking.openSettings().catch(() => {});
  }, [micPerms, start]);

  // came back from Settings with the mic allowed → ready again
  useEffect(() => {
    if (!micBlocked) return;
    const sub = AppState.addEventListener('change', async (st) => {
      if (st !== 'active') return;
      const p = await micPerms(false).catch(() => null);
      if (p?.granted) setMicBlocked(false);
    });
    return () => sub.remove();
  }, [micBlocked, micPerms]);

  const stop = useCallback(() => {
    want.current = false;
    if (mode.current === 'cloud') return void stopCloud();
    try {
      Speech?.stop();
    } catch {
      finish(null);
    }
  }, [stopCloud, finish]);

  return { listening, busy, partial, error, micBlocked, fixMic, start, stop, toggle: () => (micBlocked ? fixMic() : listening ? stop() : start()) };
}

/** Words this user is likely to say: their name, goal titles and recent task titles. */
function voiceHints(): string[] {
  const s = useStore.getState();
  const words = new Set<string>();
  if (s.name) words.add(s.name);
  s.goals.forEach((g) => words.add(g.title));
  [...s.tasks]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 60)
    .forEach((t) => words.add(t.title));
  ['Diya', 'Lau', 'tomorrow', 'gym', 'standup', 'meeting', 'call', 'deadline'].forEach((w) => words.add(w));
  return [...words].filter((w) => w.length <= 60).slice(0, 90);
}
