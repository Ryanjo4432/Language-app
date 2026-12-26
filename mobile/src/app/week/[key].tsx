import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { WordCard } from '../../components/WordCard';
import { Button, Card, IconButton, LevelBadge, Row, Screen, T, theme } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import { Word, displayWord } from '../../lib/content';
import { getWeekWords } from '../../lib/learning';
import { weekDates, weekTitle } from '../../lib/time';

export default function WeekDetail() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const router = useRouter();
  const { t } = useApp();
  const [words, setWords] = useState<Word[]>([]);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    if (key) void getWeekWords(key).then(setWords);
  }, [key]);

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ padding: 16, paddingBottom: 4 }}>
        <IconButton label={t('common.back')} onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={22} color={theme.text} />
        </IconButton>
        <View style={{ marginLeft: 12, flexShrink: 1 }}>
          <T size={22} weight="800">{key ? weekTitle(key) : ''}</T>
          <T muted size={14}>{key ? weekDates(key) : ''} · {t('weeks.wordsCount', { n: words.length })}</T>
        </View>
      </Row>
      <ScrollView contentContainerStyle={{ padding: 16 }} showsVerticalScrollIndicator={false}>
        <Button title={t('weeks.playCards')} disabled={!words.length} onPress={() => router.push({ pathname: '/play', params: { week: key } })} style={{ marginBottom: 14 }} />
        {words.map((w) => (
          <View key={w.id} style={{ marginBottom: 10 }}>
            <Pressable accessibilityRole="button" onPress={() => setOpen(open === w.id ? null : w.id)}>
              <Card style={{ padding: 14, borderRadius: 20 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flexShrink: 1 }}>
                    <T weight="700" size={18}>{displayWord(w)}</T>
                    <T muted size={15}>{w.translation}</T>
                  </View>
                  <LevelBadge level={w.level} />
                </Row>
              </Card>
            </Pressable>
            {open === w.id ? <View style={{ marginTop: 10 }}><WordCard word={w} /></View> : null}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
