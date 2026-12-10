/** Voice typing languages (speech recognition locales). The phone must support the language. */
export const VOICE_LANGS: { code: string; label: string; native: string }[] = [
  { code: 'en-IN', label: 'English (India) + Hinglish', native: 'English' },
  { code: 'en-US', label: 'English (US)', native: 'English' },
  { code: 'en-GB', label: 'English (UK)', native: 'English' },
  { code: 'hi-IN', label: 'Hindi', native: 'हिन्दी' },
  { code: 'mr-IN', label: 'Marathi', native: 'मराठी' },
  { code: 'gu-IN', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'bn-IN', label: 'Bengali', native: 'বাংলা' },
  { code: 'ta-IN', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te-IN', label: 'Telugu', native: 'తెలుగు' },
  { code: 'kn-IN', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml-IN', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'pa-IN', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'ur-IN', label: 'Urdu', native: 'اردو' },
  { code: 'es-ES', label: 'Spanish (Spain)', native: 'Español' },
  { code: 'es-MX', label: 'Spanish (Latin America)', native: 'Español' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)', native: 'Português' },
  { code: 'fr-FR', label: 'French', native: 'Français' },
  { code: 'de-DE', label: 'German', native: 'Deutsch' },
  { code: 'it-IT', label: 'Italian', native: 'Italiano' },
  { code: 'id-ID', label: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'tr-TR', label: 'Turkish', native: 'Türkçe' },
  { code: 'ru-RU', label: 'Russian', native: 'Русский' },
  { code: 'ar-SA', label: 'Arabic', native: 'العربية' },
  { code: 'ja-JP', label: 'Japanese', native: '日本語' },
  { code: 'ko-KR', label: 'Korean', native: '한국어' },
  { code: 'zh-CN', label: 'Chinese (Mandarin)', native: '中文' },
];

/** True when the phone is in India (region or time zone), even if its language is "English (US)". */
function inIndia(loc: string): boolean {
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {}
  return /-IN$/i.test(loc) || tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta';
}

/**
 * The phone's language, matched to the list above (falls back to Indian English).
 * Most Indian phones are set to "English (US)": we use Indian English there, which
 * understands Indian accents and Hinglish far better.
 */
export function deviceVoiceLang(): string {
  let loc = 'en-IN';
  try {
    loc = Intl.DateTimeFormat().resolvedOptions().locale || loc;
  } catch {}
  const norm = loc.replace('_', '-');
  if (inIndia(norm)) {
    const l = norm.split('-')[0].toLowerCase();
    if (l === 'en') return 'en-IN';
    const indian = VOICE_LANGS.find((x) => x.code.toLowerCase() === `${l}-in`);
    if (indian) return indian.code;
  }
  const exact = VOICE_LANGS.find((l) => l.code.toLowerCase() === norm.toLowerCase());
  if (exact) return exact.code;
  const lang = norm.split('-')[0].toLowerCase();
  return VOICE_LANGS.find((l) => l.code.toLowerCase().startsWith(`${lang}-`))?.code ?? 'en-IN';
}

export const voiceLangLabel = (code: string) => {
  const l = VOICE_LANGS.find((x) => x.code === code);
  return l ? (l.native === l.label || l.native === 'English' ? l.label : `${l.native} · ${l.label}`) : code;
};
