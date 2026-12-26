import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { speak, WordCard } from '../components/WordCard';
import { Button, Card, IconButton, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { Word, displayWord } from '../lib/content';
import { findWordByForm, knownForms } from '../lib/dictionary';
import { translate } from '../lib/i18n';
import { Cue, activeCue, normalizeForm, tokenize } from '../lib/srt';
import { LoadedSubtitles, loadSubtitleFile, subtitleErrorMessage } from '../lib/subtitle-files';
import { SUBTITLE_FORMAT_LABEL, kindOfFile } from '../lib/subtitles';

type Asset = DocumentPicker.DocumentPickerAsset;
const FORMAT_NAME: Record<string, string> = { srt: 'SRT', vtt: 'WebVTT', ass: 'ASS/SSA', microdvd: 'MicroDVD', sbv: 'SBV', ttml: 'TTML', sami: 'SAMI' };

/** Opens the file picker (a video and/or a subtitle file can be selected together) and sorts the result. */
async function pickFiles(): Promise<{ video?: Asset; subtitle?: LoadedSubtitles | null }> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true });
  if (r.canceled) return {};
  const video = r.assets.find((a) => kindOfFile(a.name, a.mimeType) === 'video');
  const sub = r.assets.find((a) => kindOfFile(a.name) === 'subtitle');
  if (!video && !sub) {
    Alert.alert(translate('vid.unsupportedTitle'), translate('vid.unsupportedBody', { formats: SUBTITLE_FORMAT_LABEL }));
    return {};
  }
  let subtitle: LoadedSubtitles | null | undefined;
  if (sub) {
    try {
      subtitle = await loadSubtitleFile(sub);
    } catch (e) {
      const m = subtitleErrorMessage(e);
      Alert.alert(m.title, m.body);
      subtitle = null;
    }
  }
  return { video, subtitle };
}

async function pickSubtitleOnly(): Promise<LoadedSubtitles | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0]!;
  if (kindOfFile(a.name) !== 'subtitle') {
    Alert.alert(translate('vid.notSubTitle'), translate('vid.notSubBody', { formats: SUBTITLE_FORMAT_LABEL }));
    return null;
  }
  try {
    return await loadSubtitleFile(a);
  } catch (e) {
    const m = subtitleErrorMessage(e);
    Alert.alert(m.title, m.body);
    return null;
  }
}

// ------------------------------------------------------------------------------------------------ setup screen
export default function VideoScreen() {
  const router = useRouter();
  const { t } = useApp();
  const [video, setVideo] = useState<Asset | null>(null);
  const [subs, setSubs] = useState<LoadedSubtitles | null>(null);
  const [started, setStarted] = useState(false);

  const choose = async () => {
    const r = await pickFiles();
    if (r.video) setVideo(r.video);
    if (r.subtitle) setSubs(r.subtitle);
  };
  const addSubs = async () => {
    const s = await pickSubtitleOnly();
    if (s) setSubs(s);
  };

  if (started && video) return <Player videoUri={video.uri} initialSubs={subs} onExit={() => setStarted(false)} />;

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <IconButton label={t('common.back')} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={22} color={theme.text} />
        </IconButton>

        <T size={32} weight="800" style={{ marginTop: 18 }}>{t('vid.title')}</T>
        <T muted size={16} style={{ marginTop: 6, lineHeight: 23 }}>{t('vid.intro')}</T>

        <Card style={{ marginTop: 22, alignItems: 'center', paddingVertical: 26, borderStyle: 'dashed', borderWidth: 1.5, borderColor: theme.tintBorder, backgroundColor: theme.tint }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: theme.tint, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="film" size={30} color={theme.accent} />
          </View>
          <T weight="800" size={18} style={{ marginTop: 12 }}>{video ? t('vid.chooseAnother') : t('vid.choose')}</T>
          <T muted size={13} style={{ marginTop: 4, textAlign: 'center' }}>{t('vid.tip')}</T>
          <Button title={t('vid.browse')} onPress={choose} style={{ marginTop: 16, alignSelf: 'stretch' }} />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Row>
            <Ionicons name={video ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={video ? theme.good : theme.muted} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <T weight="700">{t('vid.video')}</T>
              <T muted size={13} numberOfLines={1}>{video?.name ?? t('vid.notChosen')}</T>
            </View>
          </Row>
          <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 14 }} />
          <Row>
            <Ionicons name={subs ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={subs ? theme.good : theme.muted} />
            <View style={{ marginLeft: 12, flex: 1, marginRight: 8 }}>
              <T weight="700">{t('vid.subtitles')} <T muted size={13}>{t('vid.optional')}</T></T>
              <T muted size={13} numberOfLines={2}>{subs ? `${subs.name} · ${FORMAT_NAME[subs.format]} · ${subs.cues.length}` : t('vid.noSubsYet')}</T>
            </View>
            <Button title={subs ? t('vid.change') : t('vid.add')} variant="secondary" small onPress={addSubs} />
          </Row>
        </Card>

        <Button title={t('vid.play')} disabled={!video} onPress={() => setStarted(true)} style={{ marginTop: 18 }} />
        <T muted size={12} style={{ marginTop: 14, textAlign: 'center', lineHeight: 18 }}>
          {t('vid.formats', { formats: SUBTITLE_FORMAT_LABEL })}{'\n'}{t('vid.private')}
        </T>
      </ScrollView>
    </Screen>
  );
}

// ------------------------------------------------------------------------------------------------ player
function Notice({ tone, icon, title, body, children }: { tone: 'info' | 'warn'; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; body: string; children?: React.ReactNode }) {
  const color = tone === 'warn' ? theme.gold : theme.accent;
  return (
    <View style={{ marginTop: 10, borderRadius: 20, padding: 14, backgroundColor: tone === 'warn' ? 'rgba(251,191,36,0.12)' : theme.tint, borderWidth: 1, borderColor: tone === 'warn' ? 'rgba(251,191,36,0.4)' : theme.tintBorder }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <Ionicons name={icon} size={22} color={color} style={{ marginTop: 1 }} />
        <View style={{ marginLeft: 10, flex: 1 }}>
          <T weight="800" size={15}>{title}</T>
          <T muted size={13} style={{ marginTop: 3, lineHeight: 19 }}>{body}</T>
        </View>
      </Row>
      {children ? <Row style={{ marginTop: 12, gap: 8, flexWrap: 'wrap' }}>{children}</Row> : null}
    </View>
  );
}

const shadow = { textShadowColor: '#000', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 } as const;

function Player({ videoUri, initialSubs, onExit }: { videoUri: string; initialSubs: LoadedSubtitles | null; onExit: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const landscape = width > height;
  const { learningName, settings, t } = useApp();
  const player = useVideoPlayer(videoUri, (p) => {
    p.timeUpdateEventInterval = 0.2;
    p.play();
  });
  const [subs, setSubs] = useState<LoadedSubtitles | null>(initialSubs);
  const cues: Cue[] = subs?.cues ?? [];
  const [time, setTime] = useState(0);
  const [offset, setOffset] = useState(0); // subtitle sync correction in seconds
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<{ token: string; word: Word | null } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [tracks, setTracks] = useState(player.availableSubtitleTracks ?? []);
  const [nativeOn, setNativeOn] = useState(false);
  const [noticeHidden, setNoticeHidden] = useState(false);
  const wasPlaying = useRef(true);

  // the player may rotate; every other screen stays in portrait
  useEffect(() => {
    void ScreenOrientation.unlockAsync().catch(() => {});
    return () => {
      void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);

  useEffect(() => {
    const subs1 = player.addListener('timeUpdate', ({ currentTime }) => setTime(currentTime));
    const subs2 = player.addListener('availableSubtitleTracksChange', ({ availableSubtitleTracks }) => setTracks(availableSubtitleTracks ?? []));
    const subs3 = player.addListener('sourceLoad', ({ availableSubtitleTracks }) => {
      setTracks(availableSubtitleTracks ?? player.availableSubtitleTracks ?? []);
      setLoaded(true);
    });
    const subs4 = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') {
        setTracks(player.availableSubtitleTracks ?? []);
        setLoaded(true);
      }
    });
    return () => [subs1, subs2, subs3, subs4].forEach((s) => s.remove());
  }, [player]);

  // an added subtitle file replaces the player's own subtitles (never show both)
  useEffect(() => {
    if (subs) {
      try {
        player.subtitleTrack = null;
      } catch {
        /* no embedded tracks */
      }
      setNativeOn(false);
    }
  }, [subs, player]);

  const cue = useMemo(() => activeCue(cues, time - offset), [cues, time, offset]);
  const lines = useMemo(() => (cue ? cue.text.split('\n').map(tokenize) : []), [cue]);

  // mark the words that exist in the course
  useEffect(() => {
    const forms = lines.flat().filter((x) => x.word).map((x) => normalizeForm(x.text));
    let alive = true;
    knownForms(forms).then((s) => alive && setKnown(s));
    return () => {
      alive = false;
    };
  }, [lines]);

  const onWord = useCallback(
    async (token: string) => {
      if (!selected) wasPlaying.current = player.playing;
      player.pause();
      setSelected({ token, word: null });
      setSelected({ token, word: await findWordByForm(token) });
    },
    [player, selected],
  );

  /** Closes the word popup and continues the video. */
  const closePanel = () => {
    setSelected(null);
    if (wasPlaying.current) player.play();
  };

  const addSubtitleFile = async () => {
    const s = await pickSubtitleOnly();
    if (s) {
      setSubs(s);
      setOffset(0);
    }
  };

  const showBuiltIn = () => {
    const best = tracks.find((tr) => tr.language?.toLowerCase().startsWith(settings.learningLang ?? '__')) ?? tracks.find((tr) => tr.isDefault) ?? tracks[0];
    if (!best) return;
    try {
      player.subtitleTrack = best;
      setNativeOn(true);
    } catch {
      Alert.alert(t('vid.switchFailedTitle'), t('vid.switchFailedBody'));
    }
  };
  const hideBuiltIn = () => {
    try {
      player.subtitleTrack = null;
    } catch {
      /* ignore */
    }
    setNativeOn(false);
  };

  // ---- subtitle detection result
  let notice: React.ReactNode = null;
  if (!subs && loaded) {
    const dismiss = landscape ? <Button title={t('vid.dismiss')} variant="ghost" small onPress={() => setNoticeHidden(true)} /> : null;
    if (tracks.length === 0) {
      notice = (
        <Notice tone="warn" icon="alert-circle" title={t('vid.noSubsTitle')} body={t('vid.noSubsBody', { formats: SUBTITLE_FORMAT_LABEL })}>
          <Button title={t('vid.addFile')} small onPress={addSubtitleFile} />
          {dismiss}
        </Notice>
      );
    } else if (!nativeOn) {
      notice = (
        <Notice tone="info" icon="information-circle" title={t('vid.builtInTitle')} body={t('vid.builtInBody')}>
          <Button title={t('vid.showBuiltIn')} variant="secondary" small onPress={showBuiltIn} />
          <Button title={t('vid.addFile')} small onPress={addSubtitleFile} />
          {dismiss}
        </Notice>
      );
    } else {
      notice = (
        <Notice tone="info" icon="information-circle" title={t('vid.showingTitle')} body={t('vid.showingBody')}>
          <Button title={t('vid.hide')} variant="secondary" small onPress={hideBuiltIn} />
          <Button title={t('vid.addFile')} small onPress={addSubtitleFile} />
          {dismiss}
        </Notice>
      );
    }
  }

  // ---- the word card (portrait: below the video, landscape: popup at the right corner)
  const wordContent = selected ? (
    <ScrollView showsVerticalScrollIndicator={false}>
      {selected.word ? (
        <>
          {normalizeForm(selected.token) !== selected.word.lemma.toLowerCase() ? (
            <T muted size={13} style={{ marginBottom: 8 }}>{t('vid.formOf', { word: displayWord(selected.word) })}</T>
          ) : null}
          <WordCard word={selected.word} />
        </>
      ) : (
        <Card>
          <T weight="800" size={18}>{selected.token}</T>
          <T muted size={14} style={{ marginTop: 4 }}>{learningName ? t('vid.notInCourse', { lang: learningName }) : t('vid.notInCourseShort')}</T>
          <Button title={t('vid.pronounce')} variant="secondary" onPress={() => speak(selected.token)} style={{ marginTop: 12 }} />
        </Card>
      )}
    </ScrollView>
  ) : null;

  const video = (
    <VideoView
      player={player}
      style={landscape ? StyleSheet.absoluteFill : { flex: 1 }}
      nativeControls
      contentFit="contain"
      fullscreenOptions={{ enable: false }} // our subtitles can't be drawn over the system fullscreen player
    />
  );

  // =========================================================================================== LANDSCAPE: full screen
  if (landscape) {
    const popupWidth = Math.min(420, width * 0.44);
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <StatusBar hidden />
        {video}

        {/* tap anywhere while the popup is open: it closes and the video plays again */}
        {selected ? <Pressable accessibilityLabel={t('vid.closeResume')} style={StyleSheet.absoluteFill} onPress={closePanel} /> : null}

        {/* common looking subtitles: white text with a dark outline, centred near the bottom */}
        {subs && lines.length ? (
          <View pointerEvents="box-none" style={{ position: 'absolute', left: insets.left + 56, right: insets.right + 56, bottom: 64, alignItems: 'center' }}>
            {lines.map((tokens, li) => (
              <Text key={li} style={{ textAlign: 'center', fontSize: 24, lineHeight: 32, color: '#fff', fontWeight: '600', ...shadow }}>
                {tokens.map((tk, i) =>
                  tk.word ? (
                    <Text key={i} onPress={() => onWord(tk.text)} style={known.has(normalizeForm(tk.text)) ? { textDecorationLine: 'underline', textDecorationColor: theme.accent } : undefined}>
                      {tk.text}
                    </Text>
                  ) : (
                    <Text key={i}>{tk.text}</Text>
                  ),
                )}
              </Text>
            ))}
          </View>
        ) : null}

        {!selected ? (
          <View pointerEvents="box-none" style={{ position: 'absolute', top: Math.max(insets.top, 10), left: insets.left + 12, right: insets.right + 12, flexDirection: 'row', justifyContent: 'space-between' }}>
            <IconButton label={t('common.close')} onPress={onExit}>
              <Ionicons name="close" size={22} color={theme.text} />
            </IconButton>
            <Button title={subs ? t('vid.changeSubs') : t('vid.addSubs')} variant="secondary" small onPress={addSubtitleFile} />
          </View>
        ) : null}

        {notice && !selected && !noticeHidden ? (
          <View pointerEvents="box-none" style={{ position: 'absolute', top: 64, left: 0, right: 0, alignItems: 'center' }}>
            <View style={{ width: Math.min(520, width - 120), backgroundColor: 'rgba(14,12,10,0.88)', borderRadius: 20 }}>{notice}</View>
          </View>
        ) : null}

        {/* the word popup at the right corner */}
        {selected ? (
          <View
            style={{
              position: 'absolute', top: Math.max(insets.top, 10), right: insets.right + 10, bottom: Math.max(insets.bottom, 10), width: popupWidth,
              backgroundColor: theme.card, borderRadius: 24, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border,
            }}
          >
            <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <T weight="800" size={17} style={{ flexShrink: 1 }}>“{selected.token}”</T>
              <IconButton label={t('vid.closeResume')} onPress={closePanel} size={38}>
                <Ionicons name="close" size={20} color={theme.text} />
              </IconButton>
            </Row>
            {wordContent}
            <T muted size={11} style={{ textAlign: 'center', marginTop: 6 }}>{t('vid.tapHintLandscape')}</T>
          </View>
        ) : null}
      </View>
    );
  }

  // =========================================================================================== PORTRAIT
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style="light" />
      {/* the video sits at the very top and spans the full width: no gaps left and right */}
      <View style={{ backgroundColor: '#000', paddingTop: insets.top }}>
        <View style={{ width: '100%', aspectRatio: 16 / 9 }}>
          {video}
          <View style={{ position: 'absolute', top: 8, left: 8 }}>
            <IconButton label={t('common.close')} onPress={onExit} size={40}>
              <Ionicons name="close" size={20} color={theme.text} />
            </IconButton>
          </View>
        </View>
      </View>

      <View style={{ flex: 1, paddingHorizontal: 14, paddingTop: 4, paddingBottom: Math.max(insets.bottom, 10) }}>
        <Card style={{ marginTop: 10, minHeight: 92, justifyContent: 'center', borderRadius: 22 }}>
          {subs ? (
            lines.length ? (
              lines.map((tokens, li) => (
                <Text key={li} style={{ textAlign: 'center', fontSize: 21, lineHeight: 31, color: theme.text }}>
                  {tokens.map((tk, i) =>
                    tk.word ? (
                      <Text
                        key={i}
                        onPress={() => onWord(tk.text)}
                        style={{ color: known.has(normalizeForm(tk.text)) ? theme.accent : theme.text, fontWeight: known.has(normalizeForm(tk.text)) ? '800' : '400' }}
                      >
                        {tk.text}
                      </Text>
                    ) : (
                      <Text key={i}>{tk.text}</Text>
                    ),
                  )}
                </Text>
              ))
            ) : (
              <T muted style={{ textAlign: 'center' }}>…</T>
            )
          ) : (
            <T muted style={{ textAlign: 'center' }}>{nativeOn ? t('vid.showingLine') : t('vid.noFileYet')}</T>
          )}
        </Card>

        <View style={{ flex: 1, marginTop: 6 }}>
          {selected ? (
            <>
              <Row style={{ justifyContent: 'space-between', marginVertical: 8 }}>
                <T weight="800" size={17} style={{ flexShrink: 1 }}>“{selected.token}”</T>
                <Button title={t('vid.closeResume')} variant="secondary" small onPress={closePanel} />
              </Row>
              {wordContent}
            </>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {notice}
              <Row style={{ justifyContent: 'space-between', marginTop: 10, gap: 8 }}>
                <T muted size={12} numberOfLines={1} style={{ flex: 1 }}>{subs ? `${subs.name} · ${FORMAT_NAME[subs.format]}` : ''}</T>
                <Button title={subs ? t('vid.changeSubs') : t('vid.addSubs')} variant="secondary" small onPress={addSubtitleFile} />
              </Row>
              {subs ? (
                <Row style={{ justifyContent: 'center', gap: 8, marginTop: 10 }}>
                  <Button title="−0.5 s" variant="secondary" small onPress={() => setOffset((o) => o - 0.5)} />
                  <T muted size={12} style={{ minWidth: 60, textAlign: 'center' }}>{offset >= 0 ? '+' : ''}{offset.toFixed(1)} s</T>
                  <Button title="+0.5 s" variant="secondary" small onPress={() => setOffset((o) => o + 0.5)} />
                </Row>
              ) : null}
              <Card style={{ alignItems: 'center', marginTop: 10 }}>
                <Ionicons name="hand-left" size={26} color={theme.accent} />
                <T muted style={{ textAlign: 'center', marginTop: 6 }}>{t('vid.tapHint')}</T>
                <T muted size={12} style={{ textAlign: 'center', marginTop: 6 }}>{t('vid.highlightHint')}</T>
              </Card>
            </ScrollView>
          )}
        </View>
      </View>
    </View>
  );
}
