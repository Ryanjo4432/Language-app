import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Card, GradientCard, Row, Screen, T, theme } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import { WeekSummary, getWeeks } from '../../lib/learning';
import { weekDates, weekTitle } from '../../lib/time';

export default function Weeks() {
  const router = useRouter();
  const { t } = useApp();
  const [weeks, setWeeks] = useState<WeekSummary[]>([]);

  useFocusEffect(
    useCallback(() => {
      void getWeeks().then(setWeeks);
    }, []),
  );

  const total = weeks.reduce((a, w) => a + w.count, 0);

  return (
    <Screen>
      <FlatList
        data={weeks}
        keyExtractor={(w) => w.weekKey}
        contentContainerStyle={{ padding: 20, paddingBottom: 130 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ marginBottom: 16 }}>
            <T size={32} weight="800">{t('weeks.title')}</T>
            <T muted size={15} style={{ marginTop: 4, lineHeight: 22 }}>{t('weeks.sub')}</T>
            {total >= 4 ? (
              <GradientCard style={{ marginTop: 18, padding: 18 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1, marginRight: 12 }}>
                    <T weight="800" size={18}>{t('weeks.playAllTitle')}</T>
                    <T size={14} style={{ marginTop: 2, color: 'rgba(255,255,255,0.88)' }}>{t('weeks.playAllSub', { n: total })}</T>
                  </View>
                  <Button title={t('weeks.play')} variant="light" small onPress={() => router.push({ pathname: '/play', params: { week: 'all' } })} />
                </Row>
              </GradientCard>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Card style={{ alignItems: 'center', paddingVertical: 34 }}>
            <Ionicons name="albums-outline" size={44} color={theme.muted} />
            <T weight="800" size={17} style={{ marginTop: 10 }}>{t('weeks.emptyTitle')}</T>
            <T muted style={{ marginTop: 4, textAlign: 'center' }}>{t('weeks.emptyBody')}</T>
          </Card>
        }
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/week/${item.weekKey}`)} style={({ pressed }) => ({ marginBottom: 10, opacity: pressed ? 0.85 : 1 })}>
            <Card style={{ padding: 16 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row style={{ flexShrink: 1 }}>
                  <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: theme.tint, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="calendar" size={22} color={theme.accent} />
                  </View>
                  <View style={{ marginLeft: 14, flexShrink: 1 }}>
                    <T weight="800" size={17}>{weekTitle(item.weekKey)}</T>
                    <T muted size={13} style={{ marginTop: 2 }}>{weekDates(item.weekKey)}</T>
                  </View>
                </Row>
                <Row>
                  <T weight="800" size={20}>{item.count}</T>
                  <T muted size={12} style={{ marginLeft: 4, marginRight: 6 }}>{t('common.words')}</T>
                  <Ionicons name="chevron-forward" size={18} color={theme.muted} />
                </Row>
              </Row>
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}
