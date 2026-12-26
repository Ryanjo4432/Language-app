import { Alert, Linking, Platform } from 'react-native';
import type * as ExpoSpeech from 'expo-speech';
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

// Android speaks through our own native module (Speaker.kt), which reconnects when the voice engine was stopped.
// expo-speech is only part of the iOS app (see "autolinking" in package.json), so it must not be loaded on Android.
const iosSpeech = () => require('expo-speech') as typeof ExpoSpeech;

async function iosVoice(): Promise<ExpoSpeech.Voice | null> {
  const lang = current.toLowerCase();
  const matches = (await iosSpeech().getAvailableVoicesAsync()).filter((v) => v.language.toLowerCase().startsWith(lang.split('-')[0]!));
  const score = (v: ExpoSpeech.Voice) => (v.language.toLowerCase() === lang ? 2 : 0) + (v.quality === 'Enhanced' ? 1 : 0);
  return matches.sort((x, y) => score(y) - score(x))[0] ?? null;
}

export interface AudioStatus {
  /** installed = works offline; online = the phone only has an internet voice; missing = wrong accent; none = no speech engine */
  voice: 'installed' | 'online' | 'missing' | 'none';
  /** media volume 0-100, null where the platform does not tell (iOS) */
  volume: number | null;
}

/** Can the phone read the language being learned aloud right now? (Settings -> Pronunciation) */
export async function getAudioStatus(): Promise<AudioStatus> {
  const status = await NoRotUsage.getAudioStatus(current);
  return status ?? { voice: (await iosVoice()) ? 'installed' : 'missing', volume: null };
}

/** The phone's own text-to-speech screen, where voices are installed. */
export const openVoiceSettings = () => {
  if (Platform.OS === 'android') void Linking.sendIntent('com.android.settings.TTS_SETTINGS').catch(() => Linking.openSettings());
  else void Linking.openSettings();
};

/** Tells the user why nothing (or the wrong accent) is heard and opens the right settings screen. */
function explain(status: AudioStatus & { started: boolean }): void {
  const android = Platform.OS === 'android';
  const ok = { text: translate('common.ok') };
  const settings = { text: translate('tts.openSettings'), onPress: openVoiceSettings };
  if (status.voice === 'missing' || status.voice === 'none') {
    Alert.alert(translate('tts.missingTitle'), translate(android ? 'tts.missingAndroid' : 'tts.missingIos', { lang: currentName }), android ? [settings, ok] : [ok]);
  } else if (status.volume === 0) {
    Alert.alert(translate('audio.off'), translate('audio.muted'), [ok]);
  } else if (!status.started) {
    const why = status.voice === 'online' ? `${translate('audio.voiceOnline', { lang: currentName })}\n\n` : '';
    Alert.alert(translate('audio.off'), why + translate(android ? 'audio.howAndroid' : 'audio.howIos'), [settings, ok]);
  }
}

let explainedAuto = false;

/**
 * Reads `text` aloud in the language being learned. When that does not work, a popup says what to switch on: every time the
 * user tapped a speaker button, but only once when the app speaks by itself (`auto`, after each flash card).
 */
export async function speakText(text: string, auto = false): Promise<void> {
  let status: AudioStatus & { started: boolean };
  try {
    status = (await NoRotUsage.speak(text, current)) ?? (await speakIos(text));
  } catch {
    status = { started: false, voice: 'installed', volume: null };
  }
  const fine = status.started && status.volume !== 0 && (status.voice === 'installed' || status.voice === 'online');
  if (fine || (auto && explainedAuto)) return;
  if (auto) explainedAuto = true;
  explain(status);
}

async function speakIos(text: string): Promise<AudioStatus & { started: boolean }> {
  const speech = iosSpeech();
  void speech.stop();
  const voice = await iosVoice();
  speech.speak(text, voice ? { language: voice.language, voice: voice.identifier, rate: 0.9 } : { language: current, rate: 0.9 });
  return { started: true, voice: voice ? 'installed' : 'missing', volume: null };
}
