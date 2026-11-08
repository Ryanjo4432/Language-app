import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, ScrollViewInstance, View } from 'react-native';
import { useRouter } from 'expo-router';
import { WordCard } from '../components/WordCard';
import { Button, Loading, Row, Screen, T, useTheme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { afterWordFinished } from '../lib/ads';
import { TodaySession, completeSession, getTodaySession, saveSessionIndex } from '../lib/learning';
import { isoWeekKey } from '../lib/time';

export default function Learn() {
  const router = useRouter();
  const t = useTheme();
  const { settings, isPremium } = useApp();
  const [session, setSession] = useState<TodaySession | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const counted = useRef(0); // how many words of today's list were already counted for the ad rule

  useEffect(() => {
    (async () => {
      const s = await getTodaySession(settings.dailyGoal, settings.startLevel);
      if (s.completed || !s.words.length) return router.replace('/(tabs)');
      setSession(s);
      counted.current = s.index;
      setIndex(Math.min(s.index, s.words.length - 1));
    })();
  }, [router, settings.dailyGoal, settings.startLevel]);

  if (!session) return <Screen><Loading /></Screen>;
  const words = session.words;

  if (finished) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
          <T size={64}>🎉</T>
          <T size={28} weight="800" style={{ marginTop: 12, textAlign: 'center' }}>Great job!</T>
          <T muted size={17} style={{ marginTop: 8, textAlign: 'center' }}>
            {words.length} new words were added to this week's collection.
          </T>
          <Button title="Play flashcards now" style={{ marginTop: 28, alignSelf: 'stretch' }} onPress={() => router.replace({ pathname: '/play', params: { week: isoWeekKey() } })} />
          <Button title="Back to home" variant="secondary" style={{ marginTop: 10, alignSelf: 'stretch' }} onPress={() => router.replace('/(tabs)')} />
        </View>
      </Screen>
    );
  }

  const word = words[index]!;
  const last = index === words.length - 1;

  const next = async () => {
    setBusy(true);
    try {
      // free users: full-screen ad after every 10 NEW words (going back and forth does not count twice)
      if (index >= counted.current) {
        counted.current = index + 1;
        await afterWordFinished(isPremium);
      }
      if (last) {
        await completeSession(words);
        setFinished(true);
      } else {
        const ni = index + 1;
        await saveSessionIndex(ni);
        setIndex(ni);
        scroller.current?.scrollTo({ y: 0, animated: false });
      }
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    setIndex(index - 1);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} hitSlop={14}>
          <T size={26}>✕</T>
        </Pressable>
        <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: t.chip, marginHorizontal: 14, overflow: 'hidden' }}>
          <View style={{ width: `${((index + 1) / words.length) * 100}%`, height: 8, backgroundColor: t.primary }} />
        </View>
        <T muted weight="600">{index + 1}/{words.length}</T>
      </Row>
      <ScrollView ref={scroller} contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        <WordCard word={word} />
      </ScrollView>
      <Row style={{ padding: 16, gap: 10 }}>
        {index > 0 ? <Button title="Back" variant="secondary" onPress={back} disabled={busy} style={{ flex: 1 }} /> : null}
        <Button title={last ? 'Finish' : 'Next word'} onPress={next} loading={busy} style={{ flex: 2 }} />
      </Row>
    </Screen>
  );
}
