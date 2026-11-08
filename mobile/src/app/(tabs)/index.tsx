import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Card, GradientCard, Loading, ProgressBar, Row, Screen, T, theme } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import { Stats, TodaySession, getStats, getTodaySession } from '../../lib/learning';
import { isoWeekKey } from '../../lib/time';

function Tile({ icon, title, sub, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.8 : 1 })}>
      <Card style={{ padding: 16 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: theme.tint, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={22} color="#D8B4FE" />
        </View>
        <T weight="700" size={16} style={{ marginTop: 12 }}>{title}</T>
        <T muted size={13} style={{ marginTop: 2 }}>{sub}</T>
      </Card>
    </Pressable>
  );
}

export default function Home() {
  const router = useRouter();
  const { settings, isPremium, contentState, retryContent, refreshUser, learningName } = useApp();
  const [session, setSession] = useState<TodaySession | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (contentState !== 'ready') return;
    setSession(await getTodaySession(settings.dailyGoal, settings.startLevel));
    setStats(await getStats());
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
  const index = session?.index ?? 0;
  const started = index > 0;

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
      >
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <T muted size={14} weight="600">{learningName ? `Learning ${learningName}` : 'Welcome'}</T>
            <T size={32} weight="800">Today</T>
          </View>
          <Row style={{ gap: 8 }}>
            {stats && stats.streak > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: theme.border }}>
                <Ionicons name="flame" size={16} color="#FB923C" />
                <T weight="800" size={14} style={{ marginLeft: 4 }}>{stats.streak}</T>
              </View>
            ) : null}
            {isPremium ? (
              <View style={{ backgroundColor: theme.gold, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9 }}>
                <T size={11} weight="800" style={{ color: '#2b1d00' }}>PREMIUM</T>
              </View>
            ) : null}
          </Row>
        </Row>

        <GradientCard style={{ marginTop: 22 }}>
          {n === 0 ? (
            <>
              <Ionicons name="trophy" size={36} color="#fff" />
              <T size={22} weight="800" style={{ marginTop: 10 }}>You've learned every available word!</T>
              <T size={15} style={{ marginTop: 6, color: 'rgba(255,255,255,0.85)' }}>More words are added regularly. You can still practise your weeks.</T>
              <Button title="Go to my weeks" variant="light" style={{ marginTop: 18 }} onPress={() => router.push('/(tabs)/weeks')} />
            </>
          ) : done ? (
            <>
              <Ionicons name="checkmark-circle" size={40} color="#fff" />
              <T size={26} weight="800" style={{ marginTop: 8 }}>Done for today</T>
              <T size={15} style={{ marginTop: 6, color: 'rgba(255,255,255,0.85)' }}>{n} words were added to this week's collection. New words tomorrow.</T>
              <Button title="Play this week's flashcards" variant="light" style={{ marginTop: 18 }} onPress={() => router.push({ pathname: '/play', params: { week: isoWeekKey() } })} />
            </>
          ) : (
            <>
              <T size={13} weight="800" style={{ color: 'rgba(255,255,255,0.8)', letterSpacing: 1 }}>NEW WORDS TODAY</T>
              <Row style={{ alignItems: 'flex-end', marginTop: 4 }}>
                <T size={68} weight="800" style={{ lineHeight: 76 }}>{n}</T>
                <T size={18} weight="600" style={{ marginBottom: 14, marginLeft: 8, color: 'rgba(255,255,255,0.85)' }}>{learningName ? `${learningName} words` : 'words'}</T>
              </Row>
              {started ? (
                <View style={{ marginTop: 6 }}>
                  <ProgressBar value={index / n} />
                  <T size={13} style={{ marginTop: 6, color: 'rgba(255,255,255,0.85)' }}>{index} of {n} done</T>
                </View>
              ) : null}
              <Button title={started ? 'Continue' : 'Start learning'} variant="light" style={{ marginTop: 18 }} onPress={() => router.push('/learn')} />
            </>
          )}
        </GradientCard>

        <Card style={{ marginTop: 14 }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 14 }}>
            <T weight="700" size={16}>This week</T>
            <T muted size={13}>{stats ? `${stats.total} words learned` : ''}</T>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            {(stats?.week ?? []).map((d, i) => (
              <View key={i} style={{ alignItems: 'center', width: 38 }}>
                <T muted size={12} weight="600">{d.label}</T>
                <View
                  style={{
                    marginTop: 8, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: d.done ? theme.primary : 'transparent',
                    borderWidth: d.done ? 0 : 2, borderColor: d.today ? theme.primary : 'rgba(255,255,255,0.1)',
                  }}
                >
                  {d.done ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}
                </View>
              </View>
            ))}
          </Row>
        </Card>

        <Row style={{ gap: 12, marginTop: 14 }}>
          <Tile icon="videocam" title="Watch" sub="Video with subtitles" onPress={() => router.push('/video')} />
          <Tile icon="albums" title="My weeks" sub="Review & play" onPress={() => router.push('/(tabs)/weeks')} />
        </Row>

        {!isPremium ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/premium')} style={{ marginTop: 14 }}>
            <Card style={{ borderColor: 'rgba(168,85,247,0.45)', backgroundColor: 'rgba(168,85,247,0.1)' }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flexShrink: 1 }}>
                  <T weight="800" size={16}>Go Premium</T>
                  <T muted size={13} style={{ marginTop: 2 }}>Remove ads. One-time purchase.</T>
                </View>
                <Ionicons name="sparkles" size={24} color="#D8B4FE" />
              </Row>
            </Card>
          </Pressable>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
