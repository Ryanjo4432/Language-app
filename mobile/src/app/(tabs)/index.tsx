import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Card, GradientCard, Loading, ProgressBar, Row, Screen, T, theme } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import { LevelProgress, Stats, TodaySession, getLevelProgress, getStats, getTodaySession, startExtraSession } from '../../lib/learning';
import { isoWeekKey } from '../../lib/time';

function Tile({ icon, title, sub, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.8 : 1 })}>
      <Card style={{ padding: 16 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: theme.tint, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={22} color={theme.accent} />
        </View>
        <T weight="700" size={16} style={{ marginTop: 12 }}>{title}</T>
        <T muted size={13} style={{ marginTop: 2 }}>{sub}</T>
      </Card>
    </Pressable>
  );
}

/** "A1 -> A2": how close the learner is to finishing the current level. */
function LevelCard({ progress }: { progress: LevelProgress }) {
  const { t } = useApp();
  const cur = progress.current;
  if (!cur && !progress.allDone) return null;
  const pct = cur ? Math.round((cur.learned / cur.total) * 100) : 100;
  return (
    <Card style={{ marginTop: 14 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T weight="700" size={16}>{t('lvl.title')}</T>
        {cur ? (
          <Row style={{ backgroundColor: theme.tint, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
            <T weight="800" size={13} style={{ color: theme.accent }}>{cur.level}</T>
            <Ionicons name="arrow-forward" size={13} color={theme.accent} style={{ marginHorizontal: 5 }} />
            <T weight="800" size={13} style={{ color: theme.accent }}>{progress.next ?? '✓'}</T>
          </Row>
        ) : (
          <Ionicons name="trophy" size={20} color={theme.gold} />
        )}
      </Row>
      {cur ? (
        <>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 14 }}>
            <T size={32} weight="800">{pct}%</T>
            <T muted size={14} style={{ marginBottom: 4 }}>{t('lvl.words', { done: cur.learned, total: cur.total })}</T>
          </Row>
          <ProgressBar value={cur.learned / cur.total} color={theme.primary} track="rgba(255,255,255,0.1)" style={{ marginTop: 8, height: 10, borderRadius: 5 }} />
        </>
      ) : (
        <T weight="700" style={{ marginTop: 10 }}>{t('lvl.allDone')}</T>
      )}
      <Row style={{ marginTop: 14, gap: 6, flexWrap: 'wrap' }}>
        {progress.levels.map((l) => {
          const done = l.learned >= l.total;
          const isCur = cur?.level === l.level;
          return (
            <View
              key={l.level}
              style={{
                flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1,
                borderColor: isCur ? theme.tintBorder : 'transparent', backgroundColor: done ? theme.goodBg : isCur ? theme.tint : theme.chip,
              }}
            >
              {done ? <Ionicons name="checkmark" size={12} color={theme.good} style={{ marginRight: 3 }} /> : null}
              <T size={12} weight="800" style={{ color: done ? theme.good : isCur ? theme.accent : theme.muted }}>{l.level}</T>
            </View>
          );
        })}
      </Row>
    </Card>
  );
}

export default function Home() {
  const router = useRouter();
  const { settings, isPremium, contentState, retryContent, refreshUser, learningName, t } = useApp();
  const [session, setSession] = useState<TodaySession | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [levels, setLevels] = useState<LevelProgress | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (contentState !== 'ready') return;
    setSession(await getTodaySession(settings.dailyGoal, settings.startLevel));
    setStats(await getStats());
    setLevels(await getLevelProgress(settings.startLevel));
  }, [contentState, settings.dailyGoal, settings.startLevel]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const learnMore = async () => {
    await startExtraSession(settings.dailyGoal, settings.startLevel);
    router.push('/learn');
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshUser(); // also picks up a manual premium change
    await load();
    setRefreshing(false);
  };

  if (contentState === 'loading' && !session) return <Screen><Loading text={t('home.loading')} /></Screen>;
  if (contentState === 'error') {
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
          <Card>
            <T weight="700" size={18}>{t('home.errorTitle')}</T>
            <T muted style={{ marginTop: 6, marginBottom: 14 }}>{t('home.errorBody')}</T>
            <Button title={t('common.tryAgain')} onPress={retryContent} />
          </Card>
        </View>
      </Screen>
    );
  }

  const n = session?.words.length ?? 0;
  const done = session?.completed ?? false;
  const index = session?.index ?? 0;
  const started = index > 0;
  const dayLetters = t('days.letters').split(',');
  const white = 'rgba(255,255,255,0.88)';

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 130 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#fff" />}
      >
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flexShrink: 1 }}>
            <T muted size={14} weight="600">{learningName ? t('home.learning', { lang: learningName }) : t('home.welcome')}</T>
            <T size={32} weight="800">{t('home.today')}</T>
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
                <T size={11} weight="800" style={{ color: '#2b1d00' }}>{t('home.premiumBadge')}</T>
              </View>
            ) : null}
          </Row>
        </Row>

        <GradientCard style={{ marginTop: 22 }}>
          {n === 0 ? (
            <>
              <Ionicons name="trophy" size={36} color="#fff" />
              <T size={22} weight="800" style={{ marginTop: 10 }}>{t('home.allDoneTitle')}</T>
              <T size={15} style={{ marginTop: 6, color: white }}>{t('home.allDoneBody')}</T>
              <Button title={t('home.goWeeks')} variant="light" style={{ marginTop: 18 }} onPress={() => router.push('/(tabs)/weeks')} />
            </>
          ) : done ? (
            <>
              <Ionicons name="checkmark-circle" size={40} color="#fff" />
              <T size={26} weight="800" style={{ marginTop: 8 }}>{t('home.doneTitle')}</T>
              <T size={15} style={{ marginTop: 6, color: white }}>{t('home.doneBody', { n: stats?.today ?? n })}</T>
              <Button title={t('learn.more', { n: settings.dailyGoal })} variant="light" style={{ marginTop: 18 }} onPress={learnMore} />
              <Button title={t('home.playWeek')} variant="light" style={{ marginTop: 10 }} onPress={() => router.push({ pathname: '/play', params: { week: isoWeekKey() } })} />
            </>
          ) : (
            <>
              <T size={13} weight="800" style={{ color: white, letterSpacing: 1 }}>{t('home.newWords')}</T>
              <Row style={{ alignItems: 'flex-end', marginTop: 4 }}>
                <T size={68} weight="800" style={{ lineHeight: 76 }}>{n}</T>
                <T size={18} weight="600" style={{ marginBottom: 14, marginLeft: 8, color: white, flexShrink: 1 }}>
                  {learningName ? t('home.langWords', { lang: learningName }) : t('home.wordsOnly')}
                </T>
              </Row>
              {started ? (
                <View style={{ marginTop: 6 }}>
                  <ProgressBar value={index / n} />
                  <T size={13} style={{ marginTop: 6, color: white }}>{t('home.progressOf', { done: index, total: n })}</T>
                </View>
              ) : null}
              <Button title={started ? t('home.continue') : t('home.start')} variant="light" style={{ marginTop: 18 }} onPress={() => router.push('/learn')} />
            </>
          )}
        </GradientCard>

        {levels ? <LevelCard progress={levels} /> : null}

        <Card style={{ marginTop: 14 }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 14 }}>
            <T weight="700" size={16}>{t('home.thisWeek')}</T>
            <T muted size={13}>{stats ? t('home.learnedCount', { n: stats.total }) : ''}</T>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            {(stats?.week ?? []).map((d, i) => (
              <View key={i} style={{ alignItems: 'center', width: 38 }}>
                <T muted size={12} weight="600">{dayLetters[i] ?? d.label}</T>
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
          <Tile icon="videocam" title={t('home.watch')} sub={t('home.watchSub')} onPress={() => router.push('/video')} />
          <Tile icon="copy" title={t('home.cards')} sub={t('home.cardsSub')} onPress={() => router.push('/(tabs)/cards')} />
        </Row>

        {!isPremium ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/premium')} style={{ marginTop: 14 }}>
            <Card style={{ borderColor: theme.tintBorder, backgroundColor: theme.tint }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flexShrink: 1 }}>
                  <T weight="800" size={16}>{t('home.premiumTitle')}</T>
                  <T muted size={13} style={{ marginTop: 2 }}>{t('home.premiumSub')}</T>
                </View>
                <Ionicons name="sparkles" size={24} color={theme.accent} />
              </Row>
            </Card>
          </Pressable>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
