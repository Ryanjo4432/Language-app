import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { speak } from '../components/WordCard';
import { Button, Card, Loading, Row, Screen, T, useTheme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { Word, displayWord } from '../lib/content';
import { getAllLearnedWords, getDistractors, getWeekWords } from '../lib/learning';
import { weekTitle } from '../lib/time';

const shuffle = <A,>(a: A[]): A[] => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j]!, r[i]!];
  }
  return r;
};

/** Sentence containing the word with the word hidden: a hint for the guess. */
function maskedHint(w: Word): { de: string; tr: string } | null {
  const re = new RegExp(w.lemma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const s = w.sentences.find((x) => re.test(x.text));
  return s ? { de: s.text.replace(re, '_____'), tr: s.translation } : null;
}

/** "Guess the word": you see the meaning, pick the German word. */
export default function Play() {
  const { week } = useLocalSearchParams<{ week: string }>();
  const router = useRouter();
  const t = useTheme();
  const { learningName } = useApp();
  const [queue, setQueue] = useState<Word[] | null>(null);
  const [q, setQ] = useState(0);
  const [options, setOptions] = useState<Word[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState<Word[]>([]);
  const [pool, setPool] = useState<Word[]>([]);

  const start = useCallback(async () => {
    const words = week === 'all' ? await getAllLearnedWords() : await getWeekWords(week ?? '');
    setPool(words);
    setQueue(shuffle(words));
    setQ(0);
    setScore(0);
    setMissed([]);
    setPicked(null);
  }, [week]);

  useEffect(() => {
    void start();
  }, [start]);

  useEffect(() => {
    if (!queue || q >= queue.length) return;
    const current = queue[q]!;
    (async () => {
      const others = shuffle(pool.filter((w) => w.id !== current.id && w.pos === current.pos)).slice(0, 3);
      if (others.length < 3) {
        const more = await getDistractors(current, 3 - others.length, others.map((o) => o.id));
        others.push(...more);
      }
      setOptions(shuffle([current, ...others]));
      setPicked(null);
    })();
  }, [queue, q, pool]);

  if (!queue) return <Screen><Loading /></Screen>;
  if (!queue.length) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <T size={20} weight="700" style={{ textAlign: 'center' }}>Nothing to play yet</T>
          <T muted style={{ textAlign: 'center', marginTop: 6, marginBottom: 20 }}>Finish your daily words first.</T>
          <Button title="Back" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  if (q >= queue.length) {
    const pct = Math.round((score / queue.length) * 100);
    return (
      <Screen edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={{ padding: 24, alignItems: 'center' }}>
          <T size={60} style={{ marginTop: 20 }}>{pct >= 80 ? '🏆' : pct >= 50 ? '👍' : '💪'}</T>
          <T size={32} weight="800" style={{ marginTop: 8 }}>{score} / {queue.length}</T>
          <T muted size={16} style={{ marginTop: 4 }}>{pct}% correct</T>
          {missed.length ? (
            <Card style={{ alignSelf: 'stretch', marginTop: 22 }}>
              <T weight="700" style={{ marginBottom: 8 }}>Practise these again</T>
              {missed.map((w) => (
                <Row key={w.id} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                  <T weight="600">{displayWord(w)}</T>
                  <T muted>{w.translation}</T>
                </Row>
              ))}
            </Card>
          ) : null}
          <Button title="Play again" onPress={start} style={{ alignSelf: 'stretch', marginTop: 22 }} />
          <Button title="Done" variant="secondary" onPress={() => router.back()} style={{ alignSelf: 'stretch', marginTop: 10 }} />
        </ScrollView>
      </Screen>
    );
  }

  const current = queue[q]!;
  const hint = maskedHint(current);

  const choose = (w: Word) => {
    if (picked !== null) return;
    setPicked(w.id);
    if (w.id === current.id) setScore((s) => s + 1);
    else setMissed((m) => [...m, current]);
    speak(displayWord(current));
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} hitSlop={14}>
          <T size={26}>✕</T>
        </Pressable>
        <View style={{ flex: 1, marginHorizontal: 14 }}>
          <T muted size={13} style={{ textAlign: 'center' }}>{week === 'all' ? 'All learned words' : weekTitle(week ?? '')}</T>
        </View>
        <T muted weight="600">{q + 1}/{queue.length}</T>
      </Row>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Card style={{ paddingVertical: 24 }}>
          <T muted size={12} weight="700">WHICH {learningName.toUpperCase()} WORD MEANS…</T>
          <T size={30} weight="800" style={{ marginTop: 6 }}>{current.translation}</T>
          <T muted size={15} style={{ marginTop: 6 }}>{current.definitionUi}</T>
          {hint ? (
            <View style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: t.border }}>
              <T size={17}>{hint.de}</T>
              {hint.tr ? <T muted size={14} style={{ marginTop: 2 }}>{hint.tr}</T> : null}
            </View>
          ) : null}
        </Card>

        <View style={{ marginTop: 16 }}>
          {options.map((o) => {
            const isRight = o.id === current.id;
            const show = picked !== null;
            const bg = !show ? t.card : isRight ? t.goodBg : o.id === picked ? t.badBg : t.card;
            const border = !show ? t.border : isRight ? t.good : o.id === picked ? t.bad : t.border;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="button"
                accessibilityLabel={displayWord(o)}
                onPress={() => choose(o)}
                style={{ backgroundColor: bg, borderColor: border, borderWidth: 2, borderRadius: 14, padding: 16, marginBottom: 10 }}
              >
                <T size={20} weight="700">{displayWord(o)}</T>
              </Pressable>
            );
          })}
        </View>
        {picked !== null ? (
          <Button title={q === queue.length - 1 ? 'See result' : 'Next'} onPress={() => setQ(q + 1)} style={{ marginTop: 6 }} />
        ) : null}
      </ScrollView>
    </Screen>
  );
}
