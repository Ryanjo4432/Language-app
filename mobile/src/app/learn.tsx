import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, ScrollViewInstance, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { WordCard } from '../components/WordCard';
import { Button, GradientCard, IconButton, Loading, ProgressBar, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { afterWordFinished } from '../lib/ads';
import { TodaySession, completeSession, getTodaySession, saveSessionIndex, startExtraSession } from '../lib/learning';
import { isoWeekKey } from '../lib/time';

export default function Learn() {
  const router = useRouter();
  const { settings, isPremium, t } = useApp();
  const [session, setSession] = useState<TodaySession | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const counted = useRef(0); // how many words of today's list were already counted for the ad rule

  const show = useCallback(
    (s: TodaySession) => {
      if (s.completed || !s.words.length) return router.replace('/(tabs)');
      setSession(s);
      counted.current = s.index;
      setIndex(Math.min(s.index, s.words.length - 1));
      setFinished(false);
    },
    [router],
  );

  useEffect(() => {
    void getTodaySession(settings.dailyGoal, settings.startLevel).then(show);
  }, [show, settings.dailyGoal, settings.startLevel]);

  const more = async () => {
    setBusy(true);
    try {
      show(await startExtraSession(settings.dailyGoal, settings.startLevel));
    } finally {
      setBusy(false);
    }
  };

  if (!session) return <Screen><Loading /></Screen>;
  const words = session.words;

  if (finished) {
    return (
      <Screen edges={['top', 'bottom']}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <GradientCard style={{ alignItems: 'center', paddingVertical: 36 }}>
            <Ionicons name="trophy" size={64} color="#fff" />
            <T size={30} weight="800" style={{ marginTop: 12, textAlign: 'center' }}>{t('learn.great')}</T>
            <T size={16} style={{ marginTop: 8, textAlign: 'center', color: 'rgba(255,255,255,0.9)' }}>
              {t('learn.added', { n: words.length })}
            </T>
          </GradientCard>
          <Button title={t('learn.more', { n: settings.dailyGoal })} style={{ marginTop: 22 }} onPress={more} loading={busy} />
          <Button title={t('learn.playNow')} variant="secondary" style={{ marginTop: 10 }} onPress={() => router.replace({ pathname: '/play', params: { week: isoWeekKey() } })} />
          <Button title={t('learn.home')} variant="secondary" style={{ marginTop: 10 }} onPress={() => router.replace('/(tabs)')} />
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
        <IconButton label={t('common.close')} onPress={() => router.back()}>
          <Ionicons name="close" size={22} color={theme.text} />
        </IconButton>
        <ProgressBar value={(index + 1) / words.length} style={{ flex: 1, marginHorizontal: 16 }} />
        <T muted weight="700">{index + 1}/{words.length}</T>
      </Row>
      <ScrollView ref={scroller} contentContainerStyle={{ padding: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <WordCard word={word} />
      </ScrollView>
      <Row style={{ padding: 16, gap: 10 }}>
        {index > 0 ? <Button title={t('common.back')} variant="secondary" onPress={back} disabled={busy} style={{ flex: 1 }} /> : null}
        <Button title={last ? t('learn.finish') : t('learn.next')} onPress={next} loading={busy} style={{ flex: 2 }} />
      </Row>
    </Screen>
  );
}
