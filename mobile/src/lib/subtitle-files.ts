import { File } from 'expo-file-system';
import { translate } from './i18n';
import { Cue } from './srt';
import { SUBTITLE_FORMAT_LABEL, SubtitleError, SubtitleFormat, decodeLatin1, decodeUtf16WithBom, parseSubtitles } from './subtitles';

/** Reads a subtitle file: UTF-16 (BOM), UTF-8, or Windows-1252 / Latin-1 (many German .srt files). */
export async function readSubtitleText(uri: string): Promise<string> {
  const file = new File(uri);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const u16 = decodeUtf16WithBom(bytes);
  if (u16 !== null) return u16;
  const utf8 = await file.text();
  return utf8.includes('�') ? decodeLatin1(bytes) : utf8;
}

export interface LoadedSubtitles {
  cues: Cue[];
  format: SubtitleFormat;
  name: string;
}

export async function loadSubtitleFile(asset: { uri: string; name: string }): Promise<LoadedSubtitles> {
  const text = await readSubtitleText(asset.uri);
  const { cues, format } = parseSubtitles(text);
  return { cues, format, name: asset.name };
}

/** A friendly message for the user when a subtitle file cannot be used. */
export function subtitleErrorMessage(e: unknown): { title: string; body: string } {
  if (e instanceof SubtitleError && e.code === 'empty') return { title: translate('sub.emptyTitle'), body: translate('sub.emptyBody') };
  if (e instanceof SubtitleError && e.code === 'unsupported') {
    return { title: translate('sub.unsupportedTitle'), body: translate('sub.unsupportedBody', { formats: SUBTITLE_FORMAT_LABEL }) };
  }
  return { title: translate('sub.readFailedTitle'), body: translate('sub.readFailedBody') };
}
