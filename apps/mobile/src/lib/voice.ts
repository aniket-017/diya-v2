import { requireOptionalNativeModule } from 'expo';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { deviceVoiceLang } from './languages';
import { useStore } from './store';

type SpeechMod = typeof import('expo-speech-recognition');

/** null in Expo Go / builds without the native module linked. */
let ExpoSpeechRecognitionModule: SpeechMod['ExpoSpeechRecognitionModule'] | null = null;
let useSpeechRecognitionEvent: SpeechMod['useSpeechRecognitionEvent'] = (() => {}) as SpeechMod['useSpeechRecognitionEvent'];

// Probe the native binary first. Requiring `expo-speech-recognition` always throws
// if ExpoSpeechRecognition isn't linked (Expo Go / outdated dev client).
if (requireOptionalNativeModule('ExpoSpeechRecognition')) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('expo-speech-recognition') as SpeechMod;
  ExpoSpeechRecognitionModule = mod.ExpoSpeechRecognitionModule;
  useSpeechRecognitionEvent = mod.useSpeechRecognitionEvent;
}

/**
 * Voice typing. On-device speech recognition where available (Android / iOS),
 * the browser's Web Speech API on the web. Live words come in as you speak.
 *
 * Language: the one picked in Me → Voice language, else the phone's language.
 * ('en-IN' understands Indian English and Hinglish well.)
 */
export function useVoice(onFinal: (text: string) => void, langOverride?: string) {
  const chosen = useStore((s) => s.voiceLang);
  const lang = langOverride ?? chosen ?? deviceVoiceLang();
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const active = useRef(false);

  useSpeechRecognitionEvent('start', () => {
    if (active.current) setListening(true);
  });
  useSpeechRecognitionEvent('end', () => {
    if (!active.current) return;
    active.current = false;
    setListening(false);
    setPartial('');
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (!active.current) return;
    const text = e.results[0]?.transcript ?? '';
    if (e.isFinal) {
      if (text.trim()) onFinal(text.trim());
      setPartial('');
    } else setPartial(text);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (!active.current) return;
    active.current = false;
    setListening(false);
    setPartial('');
    if (e.error !== 'aborted' && e.error !== 'no-speech') setError(e.message || 'Voice input is not available right now.');
  });

  const start = useCallback(async () => {
    setError(null);
    if (!ExpoSpeechRecognitionModule) {
      setError('Voice needs a development build (not Expo Go).');
      return;
    }
    try {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        setError('Voice typing isn’t available on this device.');
        return;
      }
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setError('Allow microphone access to speak.');
        return;
      }
      active.current = true;
      ExpoSpeechRecognitionModule.start({
        lang,
        interimResults: true,
        continuous: true,
        addsPunctuation: true,
        maxAlternatives: 1,
        // the user's own words (goals, tasks, name) so names and jargon come out right
        contextualStrings: voiceHints(),
        // cloud recognition is much more accurate than on-device models
        requiresOnDeviceRecognition: false,
        androidRecognitionServicePackage: googleService(),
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
    } catch {
      active.current = false;
      setError('Voice typing isn’t available on this device.');
    }
  }, [lang]);

  const stop = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule?.stop();
    } catch {}
  }, []);

  return { listening, partial, error, start, stop, toggle: () => (listening ? stop() : start()) };
}

/** Android: prefer Google's speech service (most accurate, handles Indian accents) when it's installed. */
function googleService(): string | undefined {
  if (Platform.OS !== 'android' || !ExpoSpeechRecognitionModule) return undefined;
  try {
    const services = ExpoSpeechRecognitionModule.getSpeechRecognitionServices();
    return services.includes('com.google.android.googlequicksearchbox') ? 'com.google.android.googlequicksearchbox' : undefined;
  } catch {
    return undefined;
  }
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
