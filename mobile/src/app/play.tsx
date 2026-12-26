import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Chip, GradientCard, IconButton, LevelBadge, Loading, ProgressBar, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { cardToWord, listCards } from '../lib/cards';
import { LEVELS } from '../lib/config';
import { Word, displayWord } from '../lib/content';
import { DeckCard, DeckType, buildDeck, shuffle } from '../lib/deck';
import { getAllLearnedWords, getDistractors, getLearnedForms, getWeekWords } from '../lib/learning';
import { speakText } from '../lib/speech';
import { isoWeekKey, lastWeekKey, weekTitle } from '../lib/time';

const NO_FORMS: ReadonlySet<string> = new Set();

/** The user's own cards: the example with the word hidden is a hint for the guess. */
function maskedHint(w: Word): string | null {
  const re = new RegExp(w.lemma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const s = w.sentences.find((x) => re.test(x.text));
  return s ? s.text.replace(re, '_____') : null;
}

/** First screen of the game: words or sentences, which week, which level. */
function Setup({ week, onStart }: { week: string; onStart: (cards: DeckCard[], pool: Word[], from: string) => void }) {
  const router = useRouter();
  const { t } = useApp();
  const [type, setType] = useState<DeckType>('words');
  const [from, setFrom] = useState(week);
  const [level, setLevel] = useState('');
  const [words, setWords] = useState<Word[] | null>(null);
  const [forms, setForms] = useState<Map<number, Set<string>> | null>(null);

  useEffect(() => {
    let current = true;
    void (from === 'all' ? getAllLearnedWords() : getWeekWords(from)).then((w) => current && setWords(w));
    return () => {
      current = false;
    };
  }, [from]);
  useEffect(() => {
    void getLearnedForms().then(setForms);
  }, []);

  // word cards: only levels you have words of; sentence cards: every word has a sentence on each level
  const levels = LEVELS.filter((l) => type === 'sentences' || words?.some((w) => w.level === l));
  const chosen = levels.some((l) => l === level) ? level : '';
  const deck = useMemo(
    () => (words && forms ? buildDeck(words, type, chosen, (w) => forms.get(w.id) ?? NO_FORMS) : null),
    [words, forms, type, chosen],
  );

  const thisWeek = isoWeekKey();
  const lastWeek = lastWeekKey();
  const periods: [string, string][] = [[thisWeek, t('play.thisWeek')], [lastWeek, t('play.lastWeek')], ['all', t('play.allLearned')]];
  if (!periods.some(([k]) => k === week)) periods.unshift([week, weekTitle(week)]); // opened from an older week

  const wrap = { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 } as const;
  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ padding: 16, paddingBottom: 4 }}>
        <IconButton label={t('common.close')} onPress={() => router.back()}>
          <Ionicons name="close" size={22} color={theme.text} />
        </IconButton>
        <T size={22} weight="800" style={{ marginLeft: 12 }}>{t('play.setupTitle')}</T>
      </Row>
      <ScrollView contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
        <Card>
          <T weight="700">{t('play.type')}</T>
          <View style={wrap}>
            <Chip label={t('play.typeWords')} selected={type === 'words'} onPress={() => setType('words')} />
            <Chip label={t('play.typeSentences')} selected={type === 'sentences'} onPress={() => setType('sentences')} />
          </View>
          <T muted size={13}>{type === 'words' ? t('play.typeWordsHint') : t('play.typeSentencesHint')}</T>
        </Card>
        <Card style={{ marginTop: 12 }}>
          <T weight="700">{t('play.from')}</T>
          <View style={wrap}>
            {periods.map(([k, label]) => <Chip key={k} label={label} selected={from === k} onPress={() => setFrom(k)} />)}
          </View>
        </Card>
        <Card style={{ marginTop: 12 }}>
          <T weight="700">{t('play.level')}</T>
          <View style={wrap}>
            <Chip label={t('play.allLevels')} selected={!chosen} onPress={() => setLevel('')} />
            {levels.map((l) => <Chip key={l} label={l} selected={chosen === l} onPress={() => setLevel(l)} />)}
          </View>
          <T muted size={13}>{type === 'words' ? t('play.levelWordsHint') : t('play.levelSentencesHint')}</T>
        </Card>
        {deck && !deck.length ? <T muted style={{ textAlign: 'center', marginTop: 18 }}>{t('play.noneHere')}</T> : null}
      </ScrollView>
      <View style={{ padding: 16 }}>
        <Button title={t('play.start', { n: deck?.length ?? 0 })} disabled={!deck?.length} onPress={() => deck && words && onStart(deck, words, from)} />
      </View>
    </Screen>
  );
}

/** "Guess the word": you see the meaning (or a sentence with a gap) and pick the word in the language you are learning. */
export default function Play() {
  const params = useLocalSearchParams<{ week: string }>();
  const week = params.week ?? isoWeekKey();
  const router = useRouter();
  const { learningName, t } = useApp();
  const custom = week === 'custom';
  const [queue, setQueue] = useState<DeckCard[] | null>(null);
  const [q, setQ] = useState(0);
  const [options, setOptions] = useState<Word[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState<Word[]>([]);
  const [pool, setPool] = useState<Word[]>([]);
  const [from, setFrom] = useState(week);

  const start = useCallback((cards: DeckCard[], words: Word[], period: string) => {
    setFrom(period);
    setPool(words);
    setQueue(shuffle(cards));
    setQ(0);
    setScore(0);
    setMissed([]);
    setPicked(null);
  }, []);

  useEffect(() => {
    if (!custom) return;
    void listCards().then((c) => {
      const words = c.map(cardToWord);
      start(buildDeck(words, 'words', '', () => NO_FORMS), words, 'custom');
    });
  }, [custom, start]);

  useEffect(() => {
    if (!queue || q >= queue.length) return;
    const current = queue[q]!.word;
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

  if (!queue && !custom) return <Setup week={week} onStart={start} />;
  if (!queue) return <Screen><Loading /></Screen>;
  if (!queue.length) {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <T size={22} weight="800" style={{ textAlign: 'center' }}>{t('play.nothingTitle')}</T>
          <T muted style={{ textAlign: 'center', marginTop: 6, marginBottom: 20 }}>{t('cards.need2')}</T>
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
          <Button title={t('play.again')} onPress={() => start(queue, pool, from)} style={{ marginTop: 20 }} />
          {!custom ? <Button title={t('play.change')} variant="secondary" onPress={() => setQueue(null)} style={{ marginTop: 10 }} /> : null}
          <Button title={t('play.done')} variant="secondary" onPress={() => router.back()} style={{ marginTop: 10 }} />
        </ScrollView>
      </Screen>
    );
  }

  const { word: current, sentence } = queue[q]!;
  const hint = custom ? maskedHint(current) : null;
  const answered = picked !== null;

  const next = () => {
    setPicked(null); // together with the new card, so its answer never flashes up
    setOptions([]);
    setQ(q + 1);
  };

  const choose = (w: Word) => {
    if (picked !== null) return;
    setPicked(w.id);
    if (w.id === current.id) setScore((s) => s + 1);
    else setMissed((m) => [...m, current]);
    void speakText(sentence?.full ?? displayWord(current), true);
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
        <T muted size={13} style={{ textAlign: 'center', marginBottom: 10 }}>{custom ? t('play.myCards') : from === 'all' ? t('play.allLearned') : weekTitle(from)}</T>
        <GradientCard style={{ paddingVertical: 26 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T size={12} weight="800" style={{ letterSpacing: 1, color: 'rgba(255,255,255,0.8)', flexShrink: 1 }}>
              {sentence ? t('play.fill') : custom ? t('play.whichAny') : t('play.which', { lang: learningName.toUpperCase() })}
            </T>
            {sentence ? <LevelBadge level={sentence.level} /> : null}
          </Row>
          {current.imageUri ? <Image source={{ uri: current.imageUri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 16, marginTop: 12, backgroundColor: 'rgba(0,0,0,0.2)' }} /> : null}
          {sentence ? (
            <>
              <T size={24} weight="700" style={{ marginTop: 10, lineHeight: 34 }}>{answered ? sentence.full : sentence.masked}</T>
              <T size={15} style={{ marginTop: 10, color: 'rgba(255,255,255,0.88)', lineHeight: 22 }}>{sentence.translation}</T>
            </>
          ) : (
            <>
              <T size={32} weight="800" style={{ marginTop: 8 }}>{current.translation}</T>
              {answered && current.definitionUi ? <T size={15} style={{ marginTop: 6, color: 'rgba(255,255,255,0.88)', lineHeight: 22 }}>{current.definitionUi}</T> : null}
              {hint ? <T size={17} style={{ marginTop: 14, lineHeight: 25 }}>{hint}</T> : null}
            </>
          )}
        </GradientCard>

        <View style={{ marginTop: 16 }}>
          {options.map((o) => {
            const isRight = o.id === current.id;
            const show = answered;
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
        {answered ? <Button title={q === queue.length - 1 ? t('play.seeResult') : t('common.next')} onPress={next} style={{ marginTop: 6 }} /> : null}
      </ScrollView>
    </Screen>
  );
}
