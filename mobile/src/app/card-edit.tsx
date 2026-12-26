import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, IconButton, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { deleteCard, deleteImageFile, getCard, pickCardImage, saveCard } from '../lib/cards';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 18 }}>
      <T muted size={12} weight="800" style={{ letterSpacing: 1, marginBottom: 8 }}>{label.toUpperCase()}</T>
      {children}
    </View>
  );
}

const input = {
  backgroundColor: theme.card,
  color: theme.text,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: theme.border,
  paddingHorizontal: 16,
  paddingVertical: 14,
  fontSize: 17,
} as const;

/** Create or edit one of your own cards: word, meaning, example sentence and a picture. */
export default function CardEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const cardId = id ? Number(id) : undefined;
  const router = useRouter();
  const { t } = useApp();
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [example, setExample] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fresh = useRef<string | null>(null); // a picture picked in this session and not saved yet
  const saved = useRef(false);

  useEffect(() => {
    if (!cardId) return;
    void getCard(cardId).then((c) => {
      if (!c) return;
      setWord(c.word);
      setMeaning(c.meaning);
      setExample(c.example);
      setImage(c.imageUri);
    });
  }, [cardId]);

  // leaving without saving: drop the picture copy that was made for this edit
  useEffect(
    () => () => {
      if (!saved.current && fresh.current) deleteImageFile(fresh.current);
    },
    [],
  );

  const choosePicture = async () => {
    try {
      const uri = await pickCardImage();
      if (!uri) return;
      if (fresh.current) deleteImageFile(fresh.current);
      fresh.current = uri;
      setImage(uri);
    } catch {
      Alert.alert(t('cards.saveFailed'));
    }
  };

  const removePicture = () => {
    if (fresh.current) {
      deleteImageFile(fresh.current);
      fresh.current = null;
    }
    setImage(null);
  };

  const save = async () => {
    if (!word.trim() || !meaning.trim()) {
      Alert.alert(t('cards.required'));
      return;
    }
    setSaving(true);
    try {
      await saveCard({ id: cardId, word, meaning, example, imageUri: image });
      saved.current = true;
      router.back();
    } catch {
      Alert.alert(t('cards.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert(t('cards.deleteTitle'), t('cards.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          if (cardId) await deleteCard(cardId);
          saved.current = true;
          router.back();
        },
      },
    ]);

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Row style={{ padding: 16, paddingBottom: 0, justifyContent: 'space-between' }}>
          <IconButton label={t('common.close')} onPress={() => router.back()}>
            <Ionicons name="close" size={22} color={theme.text} />
          </IconButton>
          <T size={18} weight="800">{cardId ? t('cards.edit') : t('cards.new')}</T>
          {cardId ? (
            <IconButton label={t('common.delete')} onPress={remove}>
              <Ionicons name="trash-outline" size={20} color={theme.bad} />
            </IconButton>
          ) : (
            <View style={{ width: 44 }} />
          )}
        </Row>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Field label={t('cards.picture')}>
            {image ? (
              <View>
                <Image source={{ uri: image }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 22, backgroundColor: theme.surface2 }} />
                <Row style={{ gap: 8, marginTop: 10 }}>
                  <Button title={t('cards.changePicture')} variant="secondary" small onPress={choosePicture} />
                  <Button title={t('cards.removePicture')} variant="danger" small onPress={removePicture} />
                </Row>
              </View>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel={t('cards.addPicture')} onPress={choosePicture}>
                <Card style={{ alignItems: 'center', paddingVertical: 28, borderStyle: 'dashed', borderWidth: 1.5, borderColor: theme.tintBorder, backgroundColor: theme.tint }}>
                  <Ionicons name="image-outline" size={34} color={theme.accent} />
                  <T weight="700" style={{ marginTop: 8, color: theme.accent }}>{t('cards.addPicture')}</T>
                </Card>
              </Pressable>
            )}
          </Field>

          <Field label={t('cards.word')}>
            <TextInput value={word} onChangeText={setWord} placeholder={t('cards.wordPh')} placeholderTextColor={theme.muted} selectionColor={theme.primary} style={input} autoCorrect={false} />
          </Field>
          <Field label={t('cards.meaning')}>
            <TextInput value={meaning} onChangeText={setMeaning} placeholder={t('cards.meaningPh')} placeholderTextColor={theme.muted} selectionColor={theme.primary} style={input} />
          </Field>
          <Field label={t('cards.example')}>
            <TextInput
              value={example}
              onChangeText={setExample}
              placeholder={t('cards.examplePh')}
              placeholderTextColor={theme.muted}
              selectionColor={theme.primary}
              multiline
              style={[input, { minHeight: 96, textAlignVertical: 'top' }]}
            />
          </Field>

          <Button title={t('common.save')} onPress={save} loading={saving} style={{ marginTop: 26 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
