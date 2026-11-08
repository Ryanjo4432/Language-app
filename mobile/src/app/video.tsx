import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { VideoView, useVideoPlayer } from 'expo-video';
import { speak, WordCard } from '../components/WordCard';
import { Button, Card, Row, Screen, T, useTheme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { Word, displayWord } from '../lib/content';
import { findWordByForm, knownForms } from '../lib/dictionary';
import { Cue, activeCue, normalizeForm, parseSrt, tokenize } from '../lib/srt';

/** Reads a subtitle file. Many .srt files are Windows-1252 (not UTF-8): fall back to that when UTF-8 shows replacement characters. */
async function readSubtitleFile(uri: string): Promise<string> {
  const file = new File(uri);
  const utf8 = await file.text();
  if (!utf8.includes('�')) return utf8;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]!);
  return out;
}

export default function VideoScreen() {
  const router = useRouter();
  const t = useTheme();
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [videoName, setVideoName] = useState('');
  const [cues, setCues] = useState<Cue[] | null>(null);
  const [subName, setSubName] = useState('');
  const [started, setStarted] = useState(false);

  const pickVideo = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: 'video/*', copyToCacheDirectory: true });
    if (r.canceled) return;
    setVideoUri(r.assets[0]!.uri);
    setVideoName(r.assets[0]!.name);
  };

  const pickSubtitles = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (r.canceled) return;
    const asset = r.assets[0]!;
    try {
      const parsed = parseSrt(await readSubtitleFile(asset.uri));
      if (!parsed.length) {
        Alert.alert('No subtitles found', 'This file does not look like an .srt subtitle file.');
        return;
      }
      setCues(parsed);
      setSubName(asset.name);
    } catch {
      Alert.alert('Could not read the file', 'Please choose a .srt subtitle file.');
    }
  };

  if (started && videoUri && cues) return <Player videoUri={videoUri} cues={cues} onExit={() => setStarted(false)} />;

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ padding: 16, paddingBottom: 0 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={14}>
          <T size={28}>‹</T>
        </Pressable>
      </Row>
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <T size={30} weight="800">Watch with subtitles</T>
        <T muted style={{ marginTop: 6, marginBottom: 20 }}>
          Choose a video from your phone and its .srt subtitle file. Tap any word in the subtitles to see its explanation and example sentences.
        </T>

        <Card style={{ marginBottom: 12 }}>
          <T weight="700">1. Video</T>
          <T muted size={14} style={{ marginTop: 2, marginBottom: 10 }}>{videoName || 'No video chosen yet'}</T>
          <Button title={videoUri ? 'Choose another video' : 'Choose video'} variant="secondary" onPress={pickVideo} />
        </Card>
        <Card style={{ marginBottom: 20 }}>
          <T weight="700">2. Subtitles (.srt)</T>
          <T muted size={14} style={{ marginTop: 2, marginBottom: 10 }}>{cues ? `${subName} · ${cues.length} lines` : 'No subtitles chosen yet'}</T>
          <Button title={cues ? 'Choose other subtitles' : 'Choose subtitle file'} variant="secondary" onPress={pickSubtitles} />
        </Card>
        <Button title="Play" disabled={!videoUri || !cues} onPress={() => setStarted(true)} />
        <T muted size={12} style={{ marginTop: 14 }}>
          Your video and subtitle files stay on your phone - nothing is uploaded. The subtitle language should be the language you are learning.
        </T>
      </ScrollView>
    </Screen>
  );
}

function Player({ videoUri, cues, onExit }: { videoUri: string; cues: Cue[]; onExit: () => void }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 700; // tablets / landscape: the word window sits at the side
  const { learningName } = useApp();
  const player = useVideoPlayer(videoUri, (p) => {
    p.timeUpdateEventInterval = 0.2;
    p.play();
  });
  const [time, setTime] = useState(0);
  const [offset, setOffset] = useState(0); // subtitle sync correction in seconds
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<{ token: string; word: Word | null } | null>(null);
  const wasPlaying = useRef(true);

  useEffect(() => {
    const sub = player.addListener('timeUpdate', ({ currentTime }) => setTime(currentTime));
    return () => sub.remove();
  }, [player]);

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
      const word = await findWordByForm(token);
      setSelected({ token, word });
    },
    [player],
  );

  const closePanel = () => {
    setSelected(null);
    if (wasPlaying.current) player.play();
  };

  const subtitle = (
    <Card style={{ marginTop: 10, minHeight: 84, justifyContent: 'center' }}>
      {lines.length ? (
        lines.map((tokens, li) => (
          <Text key={li} style={{ textAlign: 'center', fontSize: 20, lineHeight: 30, color: t.text }}>
            {tokens.map((tk, i) =>
              tk.word ? (
                <Text
                  key={i}
                  onPress={() => onWord(tk.text)}
                  style={{ color: known.has(normalizeForm(tk.text)) ? t.primary : t.text, fontWeight: known.has(normalizeForm(tk.text)) ? '700' : '400' }}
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
      )}
    </Card>
  );

  const panel = (
    <View style={{ flex: 1 }}>
      {selected ? (
        <>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <T weight="700" size={16}>“{selected.token}”</T>
            <Button title={wasPlaying.current ? 'Close & resume' : 'Close'} variant="secondary" onPress={closePanel} style={{ minHeight: 40, paddingVertical: 8 }} />
          </Row>
          <ScrollView>
            {selected.word ? (
              <>
                {normalizeForm(selected.token) !== selected.word.lemma.toLowerCase() ? (
                  <T muted size={13} style={{ marginBottom: 8 }}>Form of: {displayWord(selected.word)}</T>
                ) : null}
                <WordCard word={selected.word} />
              </>
            ) : (
              <Card>
                <T weight="700">{selected.token}</T>
                <T muted size={14} style={{ marginTop: 4 }}>
                  {learningName ? `Not in your ${learningName} course yet.` : 'Not in your course yet.'}
                </T>
                <Button title="🔊 Pronounce" variant="secondary" onPress={() => speak(selected.token)} style={{ marginTop: 12 }} />
              </Card>
            )}
          </ScrollView>
        </>
      ) : (
        <Card style={{ alignItems: 'center' }}>
          <T size={28}>👆</T>
          <T muted style={{ textAlign: 'center', marginTop: 6 }}>Tap a word in the subtitles. The video pauses and the word card opens here.</T>
          <T muted size={12} style={{ textAlign: 'center', marginTop: 6 }}>Blue words are in your course.</T>
        </Card>
      )}
    </View>
  );

  const video = (
    <View style={{ aspectRatio: 16 / 9, backgroundColor: '#000', borderRadius: 12, overflow: 'hidden' }}>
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
    <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Stop" onPress={onExit} hitSlop={14}>
        <T size={26}>✕</T>
      </Pressable>
      <Row>
        <Button title="−0.5 s" variant="secondary" onPress={() => setOffset((o) => o - 0.5)} style={{ minHeight: 36, paddingVertical: 6, paddingHorizontal: 12 }} />
        <T muted size={12} style={{ marginHorizontal: 8, minWidth: 64, textAlign: 'center' }}>sync {offset >= 0 ? '+' : ''}{offset.toFixed(1)} s</T>
        <Button title="+0.5 s" variant="secondary" onPress={() => setOffset((o) => o + 0.5)} style={{ minHeight: 36, paddingVertical: 6, paddingHorizontal: 12 }} />
      </Row>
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
          <View style={{ flex: 1, marginTop: 10 }}>{panel}</View>
        </View>
      )}
    </Screen>
  );
}
