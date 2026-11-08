import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Card, Row, Screen, T } from '../../components/ui';
import { WeekSummary, getWeeks } from '../../lib/learning';
import { weekDates, weekTitle } from '../../lib/time';

export default function Weeks() {
  const router = useRouter();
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
        contentContainerStyle={{ padding: 20 }}
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <T size={30} weight="800">My weeks</T>
            <T muted style={{ marginTop: 2 }}>Every finished day adds words to its week. Open a week to review and play it any time.</T>
            {total >= 4 ? <Button title={`Play all ${total} learned words`} variant="secondary" style={{ marginTop: 14 }} onPress={() => router.push({ pathname: '/play', params: { week: 'all' } })} /> : null}
          </View>
        }
        ListEmptyComponent={
          <Card style={{ alignItems: 'center', paddingVertical: 30 }}>
            <T size={40}>🗂️</T>
            <T weight="700" size={17} style={{ marginTop: 8 }}>No weeks yet</T>
            <T muted style={{ marginTop: 4, textAlign: 'center' }}>Finish today's words and they will appear here.</T>
          </Card>
        }
        renderItem={({ item }) => (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/week/${item.weekKey}`)} style={{ marginBottom: 10 }}>
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <View>
                  <T weight="700" size={18}>{weekTitle(item.weekKey)}</T>
                  <T muted size={14} style={{ marginTop: 2 }}>{weekDates(item.weekKey)}</T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T weight="800" size={22}>{item.count}</T>
                  <T muted size={12}>words</T>
                </View>
              </Row>
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}
