import React from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../lib/app-context';
import { Word, displayWord } from '../lib/content';
import { speakText } from '../lib/speech';
import { Card, LevelBadge, Row, T, useTheme } from './ui';

export function speak(text: string) {
  void speakText(text);
}

/** The full lesson for one word: word + explanations in German and the user's language + 5 level-ranked examples. */
export function WordCard({ word }: { word: Word }) {
  const t = useTheme();
  const { learningNative } = useApp();
  return (
    <View>
      <Card style={{ marginBottom: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <LevelBadge level={word.level} />
          <T muted size={13}>{word.pos}</T>
        </Row>
        <Row style={{ marginTop: 10 }}>
          <T size={34} weight="800" style={{ flexShrink: 1 }} accessibilityRole="header">{displayWord(word)}</T>
          <Pressable accessibilityRole="button" accessibilityLabel={`Pronounce ${word.lemma}`} onPress={() => speak(displayWord(word))} hitSlop={12} style={{ marginLeft: 12 }}>
            <T size={26}>🔊</T>
          </Pressable>
        </Row>
        <T size={20} weight="600" style={{ marginTop: 6, color: t.primary }}>{word.translation}</T>

        <View style={{ height: 1, backgroundColor: t.border, marginVertical: 14 }} />
        <T muted size={12} weight="700">{learningNative.toUpperCase()}</T>
        <T size={16} style={{ marginTop: 2 }}>{word.definition}</T>
        <T muted size={12} weight="700" style={{ marginTop: 12 }}>YOUR LANGUAGE</T>
        <T size={16} style={{ marginTop: 2 }}>{word.definitionUi}</T>
      </Card>

      <T weight="700" size={17} style={{ marginBottom: 8 }}>Examples</T>
      {word.sentences.map((s, i) => (
        <Card key={i} style={{ marginBottom: 10, padding: 14 }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <LevelBadge level={s.level} />
            <Pressable accessibilityRole="button" accessibilityLabel="Listen to sentence" onPress={() => speak(s.text)} hitSlop={12}>
              <T size={18}>🔊</T>
            </Pressable>
          </Row>
          <T size={17}>{s.text}</T>
          {s.translation ? <T muted size={15} style={{ marginTop: 4 }}>{s.translation}</T> : null}
        </Card>
      ))}
    </View>
  );
}
