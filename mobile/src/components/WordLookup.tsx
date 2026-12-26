import React, { useEffect, useRef } from 'react';
import { Modal, Pressable, ScrollView, ScrollViewInstance, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/app-context';
import { Word, displayWord } from '../lib/content';
import { LookupEntry } from '../lib/lookup';
import { speakText } from '../lib/speech';
import { normalizeForm } from '../lib/srt';
import { Button, Card, IconButton, Row, Screen, T, theme } from './ui';

/** The tapped word, big, with a speaker button (for compounds and words that are not in the course). */
function TokenHeader({ token }: { token: string }) {
  const { t } = useApp();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <T size={30} weight="800" style={{ flexShrink: 1 }} accessibilityRole="header">{token}</T>
      <View style={{ marginLeft: 12 }}>
        <IconButton label={t('card.pronounce', { word: token })} onPress={() => void speakText(token)}>
          <Ionicons name="volume-high" size={22} color={theme.text} />
        </IconButton>
      </View>
    </Row>
  );
}

/**
 * Full-screen lookup opened from a word card. ONE Modal showing the top of a stack of looked-up words.
 * "Back to my card" (and Android's back button) closes the whole stack; "Previous word" goes one step back.
 */
export function WordLookup({
  stack, onClose, onBack, onPickWord, renderWord,
}: {
  stack: LookupEntry<Word>[];
  onClose: () => void;
  onBack: () => void;
  onPickWord: (w: Word) => void;
  renderWord: (w: Word) => React.ReactNode;
}) {
  const { t } = useApp();
  const scroller = useRef<ScrollViewInstance>(null);
  const top = stack[stack.length - 1];
  // keep showing the last card while the Modal slides away
  const last = useRef(top);
  if (top) last.current = top;
  const entry = top ?? last.current;

  // a new card (deeper or one step back) always starts at its top
  useEffect(() => {
    if (top) scroller.current?.scrollTo({ y: 0, animated: false });
  }, [top]);

  return (
    <Modal
      visible={stack.length > 0}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
    >
      <Screen edges={['top', 'bottom', 'left', 'right']}>
        <Row style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6, justifyContent: 'space-between', gap: 10 }}>
          <Button title={t('lookup.backToCard')} small onPress={onClose} style={{ flexShrink: 1 }} />
          {stack.length > 1 ? <Button title={t('lookup.previous')} variant="ghost" small onPress={onBack} style={{ flexShrink: 1 }} /> : null}
        </Row>
        <ScrollView ref={scroller} contentContainerStyle={{ padding: 16, paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
          {entry?.kind === 'word' ? (
            <>
              {normalizeForm(entry.token) !== entry.word.lemma.toLowerCase() ? (
                <T muted size={13} style={{ marginBottom: 8 }}>{t('lookup.formOf', { form: entry.token, word: displayWord(entry.word) })}</T>
              ) : null}
              {renderWord(entry.word)}
            </>
          ) : entry?.kind === 'compound' ? (
            <Card>
              <TokenHeader token={entry.token} />
              <T muted size={14} style={{ marginTop: 6, marginBottom: 6 }}>{t('lookup.compound')}</T>
              {entry.parts.map((w, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={`${displayWord(w)}, ${w.translation}`}
                  onPress={() => onPickWord(w)}
                  style={({ pressed }) => ({
                    flexDirection: 'row', alignItems: 'center', paddingVertical: 14,
                    borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border, opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <View style={{ flex: 1 }}>
                    <T size={19} weight="700">{displayWord(w)}</T>
                    <T muted size={15} style={{ marginTop: 2 }}>{w.translation}</T>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={theme.muted} />
                </Pressable>
              ))}
              <T muted size={13} style={{ marginTop: 6 }}>{t('lookup.compoundHint')}</T>
            </Card>
          ) : entry ? (
            <Card>
              <TokenHeader token={entry.token} />
              <T weight="700" size={17} style={{ marginTop: 12 }}>{t('lookup.notFoundTitle')}</T>
              <T muted size={15} style={{ marginTop: 4, lineHeight: 21 }}>{t('lookup.notFoundBody')}</T>
            </Card>
          ) : null}
        </ScrollView>
      </Screen>
    </Modal>
  );
}
