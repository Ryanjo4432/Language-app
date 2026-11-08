import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { KnownLanguagePicker, LearnLanguagePicker } from '../components/LanguagePickers';
import { Ionicons } from '@expo/vector-icons';
import { Button, IconButton, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';

/**
 * Change languages after the onboarding.
 *  mode=known    -> change the primary language (explanations are re-downloaded in the new language)
 *  mode=learning -> switch to another language pack
 * Progress for each language is kept on the device.
 */
export default function ChangeLanguage() {
  const { mode } = useLocalSearchParams<{ mode: 'known' | 'learning' }>();
  const router = useRouter();
  const { settings, applyLanguages, installing, t } = useApp();
  const [known, setKnown] = useState(settings.uiLang);
  const [learn, setLearn] = useState<string | null>(settings.learningLang);
  const [step, setStep] = useState<'known' | 'learn'>(mode === 'known' ? 'known' : 'learn');

  const save = async () => {
    if (!learn) return;
    try {
      await applyLanguages(known, learn);
      router.back();
    } catch {
      Alert.alert(t('onb.failedTitle'), t('lang.failedBody'));
    }
  };

  const chooseKnown = (code: string) => {
    setKnown(code);
    if (learn === code) setLearn(null);
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ padding: 16, paddingBottom: 0 }}>
        <IconButton label={t('common.close')} onPress={() => !installing && router.back()}>
          <Ionicons name="close" size={22} color={theme.text} />
        </IconButton>
      </Row>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        {step === 'known' ? (
          <>
            <T size={28} weight="800">{t('lang.knownTitle')}</T>
            <T muted style={{ marginTop: 6, marginBottom: 18 }}>{t('onb.s1.sub')}</T>
            <KnownLanguagePicker value={known} onChange={chooseKnown} />
            {!learn ? (
              <Button title={t('lang.nextChoose')} onPress={() => setStep('learn')} style={{ marginTop: 24 }} />
            ) : (
              <Button title={t('common.save')} onPress={save} loading={installing} style={{ marginTop: 24 }} />
            )}
          </>
        ) : (
          <>
            <T size={28} weight="800">{t('lang.learnTitle')}</T>
            <T muted style={{ marginTop: 6, marginBottom: 18 }}>
              {t('lang.learnSub')}
            </T>
            <LearnLanguagePicker known={known} value={learn} onChange={setLearn} />
            <View style={{ marginTop: 24 }}>
              <Button title={installing ? t('onb.downloading') : t('lang.download')} disabled={!learn} loading={installing} onPress={save} />
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
