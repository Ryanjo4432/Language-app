import React, { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Card, GradientCard, IconButton, Row, Screen, T, theme } from '../../components/ui';
import { Button } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import { Card as CardItem, listCards } from '../../lib/cards';

export default function Cards() {
  const router = useRouter();
  const { t } = useApp();
  const [query, setQuery] = useState('');
  const [cards, setCards] = useState<CardItem[]>([]);
  const [total, setTotal] = useState(0);

  const load = useCallback(async () => {
    setCards(await listCards(query));
    setTotal((await listCards('')).length);
  }, [query]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <Screen>
      <FlatList
        data={cards}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={{ padding: 20, paddingBottom: 130 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ marginBottom: 14 }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <T size={32} weight="800">{t('cards.title')}</T>
                <T muted size={15} style={{ marginTop: 4, lineHeight: 22 }}>{t('cards.sub')}</T>
              </View>
              <IconButton label={t('cards.add')} onPress={() => router.push('/card-edit')} size={48}>
                <Ionicons name="add" size={26} color={theme.accent} />
              </IconButton>
            </Row>

            <Row style={{ marginTop: 16, backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 14 }}>
              <Ionicons name="search" size={20} color={theme.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('cards.search')}
                placeholderTextColor={theme.muted}
                selectionColor={theme.primary}
                accessibilityLabel={t('cards.search')}
                returnKeyType="search"
                autoCorrect={false}
                style={{ flex: 1, color: theme.text, fontSize: 16, paddingVertical: 14, paddingHorizontal: 10 }}
              />
              {query ? (
                <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => setQuery('')} hitSlop={10}>
                  <Ionicons name="close-circle" size={20} color={theme.muted} />
                </Pressable>
              ) : null}
            </Row>

            {total >= 2 && !query ? (
              <GradientCard style={{ marginTop: 14, padding: 16 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <T weight="800" size={17}>{t('cards.practice')}</T>
                    <T size={13} style={{ color: 'rgba(255,255,255,0.88)', marginTop: 2 }}>{t('cards.practiceSub', { n: total })}</T>
                  </View>
                  <Button title={t('weeks.play')} variant="light" small onPress={() => router.push({ pathname: '/play', params: { week: 'custom' } })} />
                </Row>
              </GradientCard>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Card style={{ alignItems: 'center', paddingVertical: 34 }}>
            <Ionicons name={query ? 'search-outline' : 'copy-outline'} size={44} color={theme.muted} />
            <T weight="800" size={17} style={{ marginTop: 10 }}>{query ? t('cards.noMatch') : t('cards.emptyTitle')}</T>
            {!query ? <T muted style={{ marginTop: 4, textAlign: 'center' }}>{t('cards.emptyBody')}</T> : null}
          </Card>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/card-edit', params: { id: String(item.id) } })}
            style={({ pressed }) => ({ marginBottom: 10, opacity: pressed ? 0.85 : 1 })}
          >
            <Card style={{ padding: 12, borderRadius: 20 }}>
              <Row>
                {item.imageUri ? (
                  <Image source={{ uri: item.imageUri }} style={{ width: 68, height: 68, borderRadius: 14, backgroundColor: theme.surface2 }} />
                ) : (
                  <View style={{ width: 68, height: 68, borderRadius: 14, backgroundColor: theme.tint, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="text" size={26} color={theme.accent} />
                  </View>
                )}
                <View style={{ flex: 1, marginLeft: 14 }}>
                  <T weight="800" size={18} numberOfLines={1}>{item.word}</T>
                  <T muted size={15} numberOfLines={1}>{item.meaning}</T>
                  {item.example ? <T muted size={13} numberOfLines={1} style={{ marginTop: 2, fontStyle: 'italic' }}>{item.example}</T> : null}
                </View>
                <Ionicons name="chevron-forward" size={18} color={theme.muted} />
              </Row>
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}
