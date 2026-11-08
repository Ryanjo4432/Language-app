import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../lib/app-context';
import { Word, displayWord } from '../lib/content';
import { speakText } from '../lib/speech';
import { Card, GradientCard, LevelBadge, Row, T, theme } from './ui';

export function speak(text: string) {
  void speakText(text);
}

const SoftWhite = 'rgba(255,255,255,0.88)';

/** The full lesson for one word: word + explanations in the learned language and the user's language + 5 level-ranked examples. */
export function WordCard({ word }: { word: Word }) {
  const { learningNative, t } = useApp();
  return (
    <View>
      <GradientCard style={{ marginBottom: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
            <T size={12} weight="800">{word.level}</T>
          </View>
          <T size={13} weight="600" style={{ color: SoftWhite }}>{word.pos}</T>
        </Row>
        <Row style={{ marginTop: 16, justifyContent: 'space-between' }}>
          <T size={38} weight="800" style={{ flexShrink: 1 }} accessibilityRole="header">{displayWord(word)}</T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('card.pronounce', { word: word.lemma })}
            onPress={() => speak(displayWord(word))}
            hitSlop={10}
            style={({ pressed }) => ({ width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', marginLeft: 12, opacity: pressed ? 0.7 : 1 })}
          >
            <Ionicons name="volume-high" size={24} color="#fff" />
          </Pressable>
        </Row>
        <T size={21} weight="600" style={{ marginTop: 6, color: '#fff' }}>{word.translation}</T>
      </GradientCard>

      <Card style={{ marginBottom: 18 }}>
        <T muted size={12} weight="800" style={{ letterSpacing: 1 }}>{learningNative.toUpperCase()}</T>
        <T size={16} style={{ marginTop: 4, lineHeight: 23 }}>{word.definition}</T>
        <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 14 }} />
        <T muted size={12} weight="800" style={{ letterSpacing: 1 }}>{t('card.yourLanguage')}</T>
        <T size={16} style={{ marginTop: 4, lineHeight: 23 }}>{word.definitionUi}</T>
      </Card>

      <T weight="800" size={18} style={{ marginBottom: 10 }}>{t('card.examples')}</T>
      {word.sentences.map((s, i) => (
        <Card key={i} style={{ marginBottom: 10, padding: 16, borderRadius: 20 }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <LevelBadge level={s.level} />
            <Pressable accessibilityRole="button" accessibilityLabel={t('card.listen')} onPress={() => speak(s.text)} hitSlop={12}>
              <Ionicons name="volume-medium" size={22} color={theme.muted} />
            </Pressable>
          </Row>
          <T size={17} style={{ lineHeight: 25 }}>{s.text}</T>
          {s.translation ? <T muted size={15} style={{ marginTop: 6, lineHeight: 21 }}>{s.translation}</T> : null}
        </Card>
      ))}
    </View>
  );
}
