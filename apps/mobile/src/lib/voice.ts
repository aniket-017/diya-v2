import { useCallback, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

/**
 * Voice typing. On-device speech recognition where available (Android / iOS),
 * the browser's Web Speech API on the web. Live words come in as you speak.
 *
 * `lang`: 'en-IN' understands Indian English and Hinglish well; 'hi-IN' for Hindi.
 */
export function useVoice(onFinal: (text: string) => void, lang = 'en-IN') {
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
      ExpoSpeechRecognitionModule.start({ lang, interimResults: true, continuous: true, addsPunctuation: true });
    } catch {
      active.current = false;
      setError('Voice typing isn’t available on this device.');
    }
  }, [lang]);

  const stop = useCallback(() => {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {}
  }, []);

  return { listening, partial, error, start, stop, toggle: () => (listening ? stop() : start()) };
}
