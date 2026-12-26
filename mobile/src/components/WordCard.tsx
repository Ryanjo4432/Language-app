import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, TextStyle, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/app-context';
import { Word, displayWord } from '../lib/content';
import { lookupToken } from '../lib/dictionary';
import { LookupEntry, popEntry, pushEntry, sentenceStarts, topMatchesToken } from '../lib/lookup';
import { speakText } from '../lib/speech';
import { tokenize } from '../lib/srt';
import { Card, GradientCard, LevelBadge, Row, T, theme } from './ui';
import { WordLookup } from './WordLookup';

export function speak(text: string) {
  void speakText(text);
}

const SoftWhite = 'rgba(255,255,255,0.88)';

/** A tapped word and whether it starts its sentence (a capital letter there does not mean "noun"). */
export type WordPress = (token: string, firstInSentence: boolean) => void;

// tappable words only get a faint underline (dotted where the platform supports it), so the text stays easy to read
const tappable: TextStyle = { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: 'rgba(255,236,210,0.3)' };

/** Text in the learned language in which every word can be tapped (nested <Text onPress>). */
function TappableText({ text, onWordPress }: { text: string; onWordPress?: WordPress }) {
  const parts = useMemo(() => {
    const tokens = tokenize(text);
    const starts = sentenceStarts(tokens);
    return tokens.map((tk, i) => ({ ...tk, first: starts[i]! }));
  }, [text]);
  if (!onWordPress) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) =>
        p.word ? (
          <Text key={i} onPress={() => onWordPress(p.text, p.first)} style={tappable}>
            {p.text}
          </Text>
        ) : (
          p.text
        ),
      )}
    </>
  );
}

/**
 * The full lesson for one word: word + explanations in the learned language and the user's language + 6 level-ranked
 * examples (A1 ... C2). Presentational only: with `onWordPress` every word of the German explanation and the examples is tappable.
 */
export function WordCardBody({ word, onWordPress }: { word: Word; onWordPress?: WordPress }) {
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
        <T size={16} style={{ marginTop: 4, lineHeight: 23 }}>
          <TappableText text={word.definition} onWordPress={onWordPress} />
        </T>
        <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 14 }} />
        <T muted size={12} weight="800" style={{ letterSpacing: 1 }}>{t('card.yourLanguage')}</T>
        <T size={16} style={{ marginTop: 4, lineHeight: 23 }}>{word.definitionUi}</T>
      </Card>

      <T weight="800" size={18} style={{ marginBottom: onWordPress ? 2 : 10 }}>{t('card.examples')}</T>
      {onWordPress ? <T muted size={13} style={{ marginBottom: 10 }}>{t('lookup.tapHint')}</T> : null}
      {word.sentences.map((s, i) => (
        <Card key={i} style={{ marginBottom: 10, padding: 16, borderRadius: 20 }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <LevelBadge level={s.level} />
            <Pressable accessibilityRole="button" accessibilityLabel={t('card.listen')} onPress={() => speak(s.text)} hitSlop={12}>
              <Ionicons name="volume-medium" size={22} color={theme.muted} />
            </Pressable>
          </Row>
          <T size={17} style={{ lineHeight: 25 }}>
            <TappableText text={s.text} onWordPress={onWordPress} />
          </T>
          {s.translation ? <T muted size={15} style={{ marginTop: 6, lineHeight: 21 }}>{s.translation}</T> : null}
        </Card>
      ))}
    </View>
  );
}

/**
 * The word card as used by the screens (lesson, week list, video). Tapping a word opens a full-screen lookup of that
 * word; inside it words are tappable again (a stack, one Modal). The screen below keeps its scroll position and state.
 */
export function WordCard({ word }: { word: Word }) {
  const [stack, setStack] = useState<LookupEntry<Word>[]>([]);
  const stackRef = useRef(stack);
  const request = useRef(0); // a newer tap (or closing) makes older lookups stale
  const base = useMemo<LookupEntry<Word>>(() => ({ kind: 'word', token: word.lemma, word }), [word]);

  const update = useCallback((next: LookupEntry<Word>[]) => {
    stackRef.current = next;
    setStack(next);
  }, []);

  // another word on the same screen (next lesson word): start without a lookup
  useEffect(() => {
    request.current++;
    if (stackRef.current.length) update([]);
  }, [word.id, update]);

  const push = useCallback((entry: LookupEntry<Word>) => update(pushEntry(stackRef.current, base, entry)), [base, update]);

  const onWordPress = useCallback(
    async (token: string, firstInSentence: boolean) => {
      if (topMatchesToken(stackRef.current, base, token)) return; // the card on top already shows this word
      const id = ++request.current;
      let entry: LookupEntry<Word>;
      try {
        entry = await lookupToken(token, firstInSentence);
      } catch {
        entry = { kind: 'missing', token };
      }
      if (id !== request.current) return;
      push(entry);
    },
    [base, push],
  );

  const pickWord = useCallback(
    (w: Word) => {
      request.current++;
      push({ kind: 'word', token: w.lemma, word: w });
    },
    [push],
  );
  const close = useCallback(() => {
    request.current++;
    update([]);
  }, [update]);
  const back = useCallback(() => {
    request.current++;
    update(popEntry(stackRef.current));
  }, [update]);

  return (
    <>
      <WordCardBody word={word} onWordPress={onWordPress} />
      <WordLookup stack={stack} onClose={close} onBack={back} onPickWord={pickWord} renderWord={(w) => <WordCardBody word={w} onWordPress={onWordPress} />} />
    </>
  );
}
