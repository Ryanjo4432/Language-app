import { Alert, Linking, Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { NoRotUsage } from '../../modules/norot-usage';
import { translate } from './i18n';

// Pronunciation uses the text-to-speech engine that is built into the phone. Nothing is recorded or translated:
// the word is handed to the phone's voice for the language being learned (e.g. German "de-DE").
// If the phone has no voice for that language it silently falls back to its default (English) voice, which reads
// foreign words with the wrong accent - so we look for a matching voice and tell the user how to install one.
const BCP47: Record<string, string> = {
  de: 'de-DE', en: 'en-US', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', pt: 'pt-PT', tr: 'tr-TR', ru: 'ru-RU', ar: 'ar-SA', hi: 'hi-IN',
  nl: 'nl-NL', pl: 'pl-PL', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN',
};
let current = 'de-DE';
let currentName = 'German';
export const setSpeechLanguage = (code: string, displayName?: string) => {
  current = BCP47[code] ?? code;
  if (displayName) currentName = displayName;
};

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

export interface AudioStatus {
  /** installed = works offline; online = the phone only has an internet voice; missing = wrong accent; none = no speech engine */
  voice: 'installed' | 'online' | 'missing' | 'none';
  /** media volume 0-100, null where the platform does not tell (iOS) */
  volume: number | null;
}

/** Can the phone read the language being learned aloud right now? (Settings -> Pronunciation) */
export async function getAudioStatus(): Promise<AudioStatus> {
  voices = null; // a voice may have been installed since the last look
  const native = await NoRotUsage.getAudioStatus(current).catch(() => null);
  return native ?? { voice: (await pickVoice(current)) ? 'installed' : 'missing', volume: null };
}

/** The phone's own text-to-speech screen, where voices are installed. */
export const openVoiceSettings = () => {
  if (Platform.OS === 'android') void Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings());
  else void Linking.openSettings();
};

function warnMissingVoice(lang: string) {
  if (warnedFor === lang) return;
  warnedFor = lang;
  const buttons: { text: string; onPress?: () => void }[] = [{ text: translate('common.ok') }];
  if (Platform.OS === 'android') {
    buttons.unshift({ text: translate('tts.openSettings'), onPress: openVoiceSettings });
  }
  Alert.alert(translate('tts.missingTitle'), translate(Platform.OS === 'android' ? 'tts.missingAndroid' : 'tts.missingIos', { lang: currentName }), buttons);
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
