import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import { VideoView, useVideoPlayer } from 'expo-video';
import { speak, WordCard } from '../components/WordCard';
import { Button, Card, IconButton, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { Word, displayWord } from '../lib/content';
import { findWordByForm, knownForms } from '../lib/dictionary';
import { Cue, activeCue, normalizeForm, tokenize } from '../lib/srt';
import { LoadedSubtitles, loadSubtitleFile, subtitleErrorMessage } from '../lib/subtitle-files';
import { SUBTITLE_FORMAT_LABEL, kindOfFile } from '../lib/subtitles';

type Asset = DocumentPicker.DocumentPickerAsset;

/** Opens the file picker (video and/or subtitle files can be selected together) and sorts the result. */
async function pickFiles(): Promise<{ video?: Asset; subtitle?: LoadedSubtitles | null }> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true, copyToCacheDirectory: true });
  if (r.canceled) return {};
  const video = r.assets.find((a) => kindOfFile(a.name, a.mimeType) === 'video');
  const sub = r.assets.find((a) => kindOfFile(a.name) === 'subtitle');
  if (!video && !sub) {
    Alert.alert('Unsupported file', `Please choose a video (MP4, MKV, MOV, WEBM...) and/or a subtitle file (${SUBTITLE_FORMAT_LABEL}).`);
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
    Alert.alert('Not a subtitle file', `Choose a file of type ${SUBTITLE_FORMAT_LABEL}.`);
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

const FORMAT_NAME: Record<string, string> = { srt: 'SRT', vtt: 'WebVTT', ass: 'ASS/SSA', microdvd: 'MicroDVD', sbv: 'SBV', ttml: 'TTML', sami: 'SAMI' };

// ------------------------------------------------------------------------------------------------ setup screen
export default function VideoScreen() {
  const router = useRouter();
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
        <IconButton label="Back" onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={22} color={theme.text} />
        </IconButton>

        <T size={32} weight="800" style={{ marginTop: 18 }}>Watch with subtitles</T>
        <T muted size={16} style={{ marginTop: 6, lineHeight: 23 }}>
          Play a video from your phone and tap any word in the subtitles to see its explanation and example sentences.
        </T>

        <Card style={{ marginTop: 22, alignItems: 'center', paddingVertical: 26, borderStyle: 'dashed', borderWidth: 1.5, borderColor: 'rgba(168,85,247,0.5)', backgroundColor: 'rgba(168,85,247,0.07)' }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: theme.tint, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="film" size={30} color="#D8B4FE" />
          </View>
          <T weight="800" size={18} style={{ marginTop: 12 }}>{video ? 'Choose another video' : 'Choose a video'}</T>
          <T muted size={13} style={{ marginTop: 4, textAlign: 'center' }}>Tip: select the video and its subtitle file together.</T>
          <Button title="Browse files" onPress={choose} style={{ marginTop: 16, alignSelf: 'stretch' }} />
        </Card>

        <Card style={{ marginTop: 14 }}>
          <Row>
            <Ionicons name={video ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={video ? theme.good : theme.muted} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <T weight="700">Video</T>
              <T muted size={13} numberOfLines={1}>{video?.name ?? 'Not chosen yet'}</T>
            </View>
          </Row>
          <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 14 }} />
          <Row>
            <Ionicons name={subs ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={subs ? theme.good : theme.muted} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <T weight="700">Subtitles <T muted size={13}>(optional)</T></T>
              <T muted size={13} numberOfLines={1}>{subs ? `${subs.name} · ${FORMAT_NAME[subs.format]} · ${subs.cues.length} lines` : 'None yet. We check the video for built-in subtitles.'}</T>
            </View>
            <Button title={subs ? 'Change' : 'Add'} variant="secondary" small onPress={addSubs} />
          </Row>
        </Card>

        <Button title="Play" disabled={!video} onPress={() => setStarted(true)} style={{ marginTop: 18 }} />
        <T muted size={12} style={{ marginTop: 14, textAlign: 'center', lineHeight: 18 }}>
          Subtitle formats: {SUBTITLE_FORMAT_LABEL}.{'\n'}Your files stay on your phone - nothing is uploaded.
        </T>
      </ScrollView>
    </Screen>
  );
}

// ------------------------------------------------------------------------------------------------ player
function Notice({ tone, icon, title, body, children }: { tone: 'info' | 'warn'; icon: React.ComponentProps<typeof Ionicons>['name']; title: string; body: string; children?: React.ReactNode }) {
  const color = tone === 'warn' ? theme.gold : '#D8B4FE';
  return (
    <View style={{ marginTop: 10, borderRadius: 20, padding: 14, backgroundColor: tone === 'warn' ? 'rgba(251,191,36,0.10)' : 'rgba(168,85,247,0.12)', borderWidth: 1, borderColor: tone === 'warn' ? 'rgba(251,191,36,0.35)' : 'rgba(168,85,247,0.4)' }}>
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

function Player({ videoUri, initialSubs, onExit }: { videoUri: string; initialSubs: LoadedSubtitles | null; onExit: () => void }) {
  const { width } = useWindowDimensions();
  const wide = width >= 700; // tablets / landscape: the word window sits at the side
  const { learningName, settings } = useApp();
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
  const wasPlaying = useRef(true);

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

  // colour the words that exist in the course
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
      wasPlaying.current = player.playing;
      player.pause();
      setSelected({ token, word: null });
      setSelected({ token, word: await findWordByForm(token) });
    },
    [player],
  );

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
    const best = tracks.find((t) => t.language?.toLowerCase().startsWith(settings.learningLang ?? '__')) ?? tracks.find((t) => t.isDefault) ?? tracks[0];
    if (!best) return;
    try {
      player.subtitleTrack = best;
      setNativeOn(true);
    } catch {
      Alert.alert('Could not switch subtitles', 'Use the player controls to choose a subtitle track.');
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

  // ---- the subtitle line with tappable words
  const subtitle = (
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
                    style={{ color: known.has(normalizeForm(tk.text)) ? '#D8B4FE' : theme.text, fontWeight: known.has(normalizeForm(tk.text)) ? '800' : '400' }}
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
        <T muted style={{ textAlign: 'center' }}>{nativeOn ? 'Showing the video\'s built-in subtitles' : 'No subtitle file yet'}</T>
      )}
    </Card>
  );

  // ---- subtitle detection result
  let notice: React.ReactNode = null;
  if (!subs && loaded) {
    if (tracks.length === 0) {
      notice = (
        <Notice tone="warn" icon="alert-circle" title="No subtitles found in this video" body={`Add a subtitle file to read along and tap words. Supported: ${SUBTITLE_FORMAT_LABEL}.`}>
          <Button title="Add subtitle file" small onPress={addSubtitleFile} />
        </Notice>
      );
    } else if (!nativeOn) {
      notice = (
        <Notice tone="info" icon="information-circle" title="This video has built-in subtitles" body="You can show them, but words in built-in subtitles can't be tapped. Add a subtitle file for tap-a-word.">
          <Button title="Show built-in" variant="secondary" small onPress={showBuiltIn} />
          <Button title="Add subtitle file" small onPress={addSubtitleFile} />
        </Notice>
      );
    } else {
      notice = (
        <Notice tone="info" icon="information-circle" title="Showing built-in subtitles" body="To tap words, add a subtitle file (SRT, VTT, ASS ...).">
          <Button title="Hide" variant="secondary" small onPress={hideBuiltIn} />
          <Button title="Add subtitle file" small onPress={addSubtitleFile} />
        </Notice>
      );
    }
  }

  const syncRow = subs ? (
    <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
      <T muted size={12} numberOfLines={1} style={{ flex: 1 }}>{subs.name} · {FORMAT_NAME[subs.format]}</T>
      <Row style={{ gap: 6 }}>
        <Button title="−0.5s" variant="secondary" small onPress={() => setOffset((o) => o - 0.5)} />
        <T muted size={12} style={{ minWidth: 52, textAlign: 'center' }}>{offset >= 0 ? '+' : ''}{offset.toFixed(1)} s</T>
        <Button title="+0.5s" variant="secondary" small onPress={() => setOffset((o) => o + 0.5)} />
      </Row>
    </Row>
  ) : null;

  const panel = (
    <View style={{ flex: 1 }}>
      {selected ? (
        <>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <T weight="800" size={17}>“{selected.token}”</T>
            <Button title={wasPlaying.current ? 'Close & resume' : 'Close'} variant="secondary" small onPress={closePanel} />
          </Row>
          <ScrollView showsVerticalScrollIndicator={false}>
            {selected.word ? (
              <>
                {normalizeForm(selected.token) !== selected.word.lemma.toLowerCase() ? (
                  <T muted size={13} style={{ marginBottom: 8 }}>Form of: {displayWord(selected.word)}</T>
                ) : null}
                <WordCard word={selected.word} />
              </>
            ) : (
              <Card>
                <T weight="800" size={18}>{selected.token}</T>
                <T muted size={14} style={{ marginTop: 4 }}>{learningName ? `Not in your ${learningName} course yet.` : 'Not in your course yet.'}</T>
                <Button title="Pronounce" variant="secondary" onPress={() => speak(selected.token)} style={{ marginTop: 12 }} />
              </Card>
            )}
          </ScrollView>
        </>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false}>
          {notice}
          {syncRow}
          <Card style={{ alignItems: 'center', marginTop: 10 }}>
            <Ionicons name="hand-left" size={26} color="#D8B4FE" />
            <T muted style={{ textAlign: 'center', marginTop: 6 }}>Tap a word in the subtitles. The video pauses and the word card opens here.</T>
            <T muted size={12} style={{ textAlign: 'center', marginTop: 6 }}>Purple words are in your course.</T>
          </Card>
        </ScrollView>
      )}
    </View>
  );

  const video = (
    <View style={{ aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 22, overflow: 'hidden' }}>
      <VideoView
        player={player}
        style={{ flex: 1 }}
        nativeControls
        contentFit="contain"
        fullscreenOptions={{ enable: false }} // our subtitles can't be drawn over the system fullscreen player
      />
    </View>
  );

  const topBar = (
    <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
      <IconButton label="Stop" onPress={onExit}>
        <Ionicons name="close" size={22} color={theme.text} />
      </IconButton>
      <Button title={subs ? 'Change subtitles' : 'Add subtitles'} variant="secondary" small onPress={addSubtitleFile} />
    </Row>
  );

  return (
    <Screen edges={['top', 'bottom']}>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', padding: 14, gap: 14 }}>
          <View style={{ flex: 3 }}>
            {topBar}
            {video}
            {subtitle}
          </View>
          <View style={{ flex: 2 }}>{panel}</View>
        </View>
      ) : (
        <View style={{ flex: 1, padding: 14 }}>
          {topBar}
          {video}
          {subtitle}
          <View style={{ flex: 1, marginTop: 6 }}>{panel}</View>
        </View>
      )}
    </Screen>
  );
}
