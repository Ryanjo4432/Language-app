import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { speak } from '../components/WordCard';
import { Button, Card, GradientCard, IconButton, Loading, ProgressBar, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { cardToWord, listCards } from '../lib/cards';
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

/** "Guess the word": you see the meaning, pick the word in the language you are learning. */
export default function Play() {
  const { week } = useLocalSearchParams<{ week: string }>();
  const router = useRouter();
  const { learningName, t } = useApp();
  const custom = week === 'custom';
  const [queue, setQueue] = useState<Word[] | null>(null);
  const [q, setQ] = useState(0);
  const [options, setOptions] = useState<Word[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState<Word[]>([]);
  const [pool, setPool] = useState<Word[]>([]);

  const start = useCallback(async () => {
    const words = custom ? (await listCards()).map(cardToWord) : week === 'all' ? await getAllLearnedWords() : await getWeekWords(week ?? '');
    setPool(words);
    setQueue(shuffle(words));
    setQ(0);
    setScore(0);
    setMissed([]);
    setPicked(null);
  }, [week, custom]);

  useEffect(() => {
    void start();
  }, [start]);

  useEffect(() => {
    if (!queue || q >= queue.length) return;
    const current = queue[q]!;
    (async () => {
      const others = shuffle(pool.filter((w) => w.id !== current.id && w.pos === current.pos)).slice(0, 3);
      if (others.length < 3 && !custom) {
        const more = await getDistractors(current, 3 - others.length, others.map((o) => o.id));
        others.push(...more);
      }
      setOptions(shuffle([current, ...others]));
      setPicked(null);
    })();
  }, [queue, q, pool, custom]);

  if (!queue) return <Screen><Loading /></Screen>;
  if (!queue.length) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <T size={22} weight="800" style={{ textAlign: 'center' }}>{t('play.nothingTitle')}</T>
          <T muted style={{ textAlign: 'center', marginTop: 6, marginBottom: 20 }}>{custom ? t('cards.need2') : t('play.nothingBody')}</T>
          <Button title={t('common.back')} onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  if (q >= queue.length) {
    const pct = Math.round((score / queue.length) * 100);
    return (
      <Screen edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={{ padding: 20 }} showsVerticalScrollIndicator={false}>
          <GradientCard style={{ alignItems: 'center', paddingVertical: 34, marginTop: 20 }}>
            <Ionicons name={pct >= 80 ? 'trophy' : pct >= 50 ? 'thumbs-up' : 'barbell'} size={56} color="#fff" />
            <T size={44} weight="800" style={{ marginTop: 8 }}>{score} / {queue.length}</T>
            <T size={16} style={{ color: 'rgba(255,255,255,0.9)' }}>{t('play.correct', { pct })}</T>
          </GradientCard>
          {missed.length ? (
            <Card style={{ marginTop: 16 }}>
              <T weight="800" style={{ marginBottom: 8 }}>{t('play.practiceAgain')}</T>
              {missed.map((w) => (
                <Row key={w.id} style={{ justifyContent: 'space-between', paddingVertical: 5 }}>
                  <T weight="700">{displayWord(w)}</T>
                  <T muted>{w.translation}</T>
                </Row>
              ))}
            </Card>
          ) : null}
          <Button title={t('play.again')} onPress={start} style={{ marginTop: 20 }} />
          <Button title={t('play.done')} variant="secondary" onPress={() => router.back()} style={{ marginTop: 10 }} />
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
        <IconButton label={t('common.close')} onPress={() => router.back()}>
          <Ionicons name="close" size={22} color={theme.text} />
        </IconButton>
        <View style={{ flex: 1, marginHorizontal: 16 }}>
          <ProgressBar value={(q + 1) / queue.length} />
        </View>
        <T muted weight="700">{q + 1}/{queue.length}</T>
      </Row>
      <ScrollView contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
        <T muted size={13} style={{ textAlign: 'center', marginBottom: 10 }}>{custom ? t('play.myCards') : week === 'all' ? t('play.allLearned') : weekTitle(week ?? '')}</T>
        <GradientCard style={{ paddingVertical: 26 }}>
          <T size={12} weight="800" style={{ letterSpacing: 1, color: 'rgba(255,255,255,0.8)' }}>{custom ? t('play.whichAny') : t('play.which', { lang: learningName.toUpperCase() })}</T>
          {current.imageUri ? <Image source={{ uri: current.imageUri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 16, marginBottom: 12, backgroundColor: 'rgba(0,0,0,0.2)' }} /> : null}
          <T size={32} weight="800" style={{ marginTop: 8 }}>{current.translation}</T>
          <T size={15} style={{ marginTop: 6, color: 'rgba(255,255,255,0.88)', lineHeight: 22 }}>{current.definitionUi}</T>
          {hint ? (
            <View style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)' }}>
              <T size={17} style={{ lineHeight: 25 }}>{hint.de}</T>
              {hint.tr ? <T size={14} style={{ marginTop: 2, color: 'rgba(255,255,255,0.8)' }}>{hint.tr}</T> : null}
            </View>
          ) : null}
        </GradientCard>

        <View style={{ marginTop: 16 }}>
          {options.map((o) => {
            const isRight = o.id === current.id;
            const show = picked !== null;
            const bg = !show ? theme.card : isRight ? theme.goodBg : o.id === picked ? theme.badBg : theme.card;
            const border = !show ? theme.border : isRight ? theme.good : o.id === picked ? theme.bad : theme.border;
            return (
              <Pressable
                key={o.id}
                accessibilityRole="button"
                accessibilityLabel={displayWord(o)}
                onPress={() => choose(o)}
                style={({ pressed }) => ({ backgroundColor: bg, borderColor: border, borderWidth: 1.5, borderRadius: 20, padding: 18, marginBottom: 10, opacity: pressed ? 0.85 : 1 })}
              >
                <Row style={{ justifyContent: 'space-between' }}>
                  <T size={20} weight="700">{displayWord(o)}</T>
                  {show && isRight ? <Ionicons name="checkmark-circle" size={24} color={theme.good} /> : null}
                  {show && !isRight && o.id === picked ? <Ionicons name="close-circle" size={24} color={theme.bad} /> : null}
                </Row>
              </Pressable>
            );
          })}
        </View>
        {picked !== null ? <Button title={q === queue.length - 1 ? t('play.seeResult') : t('common.next')} onPress={() => setQ(q + 1)} style={{ marginTop: 6 }} /> : null}
      </ScrollView>
    </Screen>
  );
}
