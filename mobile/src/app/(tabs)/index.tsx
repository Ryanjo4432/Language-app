import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Card, Loading, Row, Screen, T, useTheme } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import { TodaySession, getTodaySession, learnedTotal } from '../../lib/learning';
import { isoWeekKey } from '../../lib/time';

export default function Home() {
  const router = useRouter();
  const t = useTheme();
  const { settings, isPremium, contentState, retryContent, refreshUser } = useApp();
  const [session, setSession] = useState<TodaySession | null>(null);
  const [total, setTotal] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (contentState !== 'ready') return;
    setSession(await getTodaySession(settings.dailyGoal, settings.startLevel));
    setTotal(await learnedTotal());
  }, [contentState, settings.dailyGoal, settings.startLevel]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshUser(); // also picks up a manual premium change
    await load();
    setRefreshing(false);
  };

  if (contentState === 'loading' && !session) return <Screen><Loading text="Downloading your words…" /></Screen>;
  if (contentState === 'error') {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <Card>
            <T weight="700" size={18}>Couldn't load words</T>
            <T muted style={{ marginTop: 6, marginBottom: 14 }}>Check your internet connection. After the first download the app works offline.</T>
            <Button title="Try again" onPress={retryContent} />
          </Card>
        </View>
      </Screen>
    );
  }

  const n = session?.words.length ?? 0;
  const done = session?.completed ?? false;
  const started = (session?.index ?? 0) > 0;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T size={30} weight="800">Today</T>
          {isPremium ? (
            <View style={{ backgroundColor: t.gold, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}>
              <T size={12} weight="800" style={{ color: '#2b1d00' }}>PREMIUM</T>
            </View>
          ) : null}
        </Row>
        <T muted style={{ marginTop: 2 }}>{total} words learned · level {settings.startLevel}+ · {settings.dailyGoal} per day</T>

        <Card style={{ marginTop: 20, alignItems: 'center', paddingVertical: 28 }}>
          {n === 0 ? (
            <>
              <T size={44}>🎉</T>
              <T size={20} weight="700" style={{ marginTop: 8, textAlign: 'center' }}>You've learned every available word!</T>
              <T muted style={{ marginTop: 6, textAlign: 'center' }}>More words are added regularly. You can still practise your weeks.</T>
              <Button title="Go to my weeks" variant="secondary" style={{ marginTop: 18, alignSelf: 'stretch' }} onPress={() => router.push('/(tabs)/weeks')} />
            </>
          ) : done ? (
            <>
              <T size={44}>✅</T>
              <T size={20} weight="700" style={{ marginTop: 8 }}>Done for today!</T>
              <T muted style={{ marginTop: 6, textAlign: 'center' }}>{n} words were added to this week's collection. Come back tomorrow for new ones.</T>
              <Button title="Play this week's flashcards" style={{ marginTop: 18, alignSelf: 'stretch' }} onPress={() => router.push({ pathname: '/play', params: { week: isoWeekKey() } })} />
            </>
          ) : (
            <>
              <T size={54} weight="800">{n}</T>
              <T muted size={16}>new words waiting</T>
              {started ? <T muted size={14} style={{ marginTop: 8 }}>Progress: {session!.index} / {n}</T> : null}
              <Button title={started ? 'Continue' : 'Start learning'} style={{ marginTop: 20, alignSelf: 'stretch' }} onPress={() => router.push('/learn')} />
            </>
          )}
        </Card>

        <Pressable accessibilityRole="button" onPress={() => router.push('/video')} style={{ marginTop: 16 }}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ flexShrink: 1 }}>
                <T weight="700" size={16}>🎬 Watch with subtitles</T>
                <T muted size={14} style={{ marginTop: 2 }}>Play your own video with .srt subtitles and tap any word.</T>
              </View>
              <T muted size={22}>›</T>
            </Row>
          </Card>
        </Pressable>

        {!isPremium ? (
          <Card style={{ marginTop: 16 }}>
            <T weight="700" size={16}>Remove ads with Premium</T>
            <T muted size={14} style={{ marginTop: 4, marginBottom: 12 }}>One-time purchase. No subscription.</T>
            <Button title="See Premium" variant="secondary" onPress={() => router.push('/premium')} />
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
