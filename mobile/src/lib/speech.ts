import { Alert, Linking, Platform } from 'react-native';
import * as Speech from 'expo-speech';

// Pronunciation uses the text-to-speech engine that is built into the phone. Nothing is recorded or translated:
// the word is handed to the phone's voice for the language being learned (e.g. German "de-DE").
// If the phone has no voice for that language it silently falls back to its default (English) voice, which reads
// foreign words with the wrong accent - so we look for a matching voice and tell the user how to install one.
const BCP47: Record<string, string> = {
  de: 'de-DE', en: 'en-US', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', pt: 'pt-PT', tr: 'tr-TR', ru: 'ru-RU', ar: 'ar-SA', hi: 'hi-IN',
  nl: 'nl-NL', pl: 'pl-PL', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN',
};
let current = 'de-DE';
export const setSpeechLanguage = (code: string) => {
  current = BCP47[code] ?? code;
};
export const getSpeechLanguage = () => current;

const norm = (s: string) => s.replace('_', '-').toLowerCase();
let voices: Speech.Voice[] | null = null;
let warnedFor = '';

async function pickVoice(lang: string): Promise<Speech.Voice | null> {
  try {
    voices ??= await Speech.getAvailableVoicesAsync();
  } catch {
    return null;
  }
  const prefix = norm(lang).split('-')[0]!;
  const matches = voices.filter((v) => norm(v.language).startsWith(prefix));
  if (!matches.length) return null;
  const exact = matches.filter((v) => norm(v.language) === norm(lang));
  const pool = exact.length ? exact : matches;
  // prefer higher quality voices when the platform reports it
  return [...pool].sort((a, b) => Number(b.quality === 'Enhanced') - Number(a.quality === 'Enhanced'))[0]!;
}

function warnMissingVoice(lang: string) {
  if (warnedFor === lang) return;
  warnedFor = lang;
  const name = lang.split('-')[0]!.toUpperCase();
  const buttons: { text: string; onPress?: () => void }[] = [{ text: 'OK' }];
  if (Platform.OS === 'android') buttons.unshift({ text: 'Open settings', onPress: () => void Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings()) });
  Alert.alert(
    'Voice not installed',
    Platform.OS === 'android'
      ? `Your phone has no ${name} voice, so words are read with an English accent.\n\nInstall it: Settings → System → Languages & input → Text-to-speech output → (gear next to Google) → Install voice data → choose the language.`
      : `Your iPhone has no ${name} voice, so words are read with an English accent.\n\nInstall it: Settings → Accessibility → Spoken Content → Voices → choose the language and download a voice.`,
    buttons,
  );
}

/** Reads `text` aloud in the language being learned. */
export async function speakText(text: string): Promise<void> {
  Speech.stop();
  const voice = await pickVoice(current);
  if (!voice) {
    warnMissingVoice(current);
    Speech.speak(text, { language: current, rate: 0.9 });
    return;
  }
  Speech.speak(text, { language: voice.language, voice: voice.identifier, rate: 0.9 });
}
