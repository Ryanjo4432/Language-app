import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { KnownLanguagePicker, LearnLanguagePicker } from '../components/LanguagePickers';
import { Button, Chip, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { DAILY_GOALS, LEGAL, LEVELS } from '../lib/config';

/** 1) primary language  2) language to learn (never the primary one)  3) level + daily goal  -> download the language pack */
export default function Onboarding() {
  const router = useRouter();
  const { settings, finishOnboarding, installing } = useApp();
  const [step, setStep] = useState(1);
  const [known, setKnown] = useState(settings.uiLang);
  const [learn, setLearn] = useState<string | null>(null);
  const [level, setLevel] = useState(settings.startLevel);
  const [goal, setGoal] = useState(settings.dailyGoal);

  const chooseKnown = (code: string) => {
    setKnown(code);
    if (learn === code) setLearn(null); // you cannot learn the language you already speak
  };

  const start = async () => {
    if (!learn) return;
    try {
      await finishOnboarding({ uiLang: known, learningLang: learn, startLevel: level, dailyGoal: goal });
      router.replace('/(tabs)');
    } catch {
      Alert.alert('Download failed', 'The language pack could not be downloaded. Check your internet connection and try again.');
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {[1, 2, 3].map((i) => (
            <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? theme.primary : 'rgba(255,255,255,0.12)' }} />
          ))}
        </View>

        {step === 1 ? (
          <>
            <T size={30} weight="800" style={{ marginTop: 6 }}>What is your primary language?</T>
            <T muted size={16} style={{ marginTop: 6, marginBottom: 18 }}>
              Explanations and translations will be shown in this language.
            </T>
            <KnownLanguagePicker value={known} onChange={chooseKnown} />
            <Button title="Continue" onPress={() => setStep(2)} style={{ marginTop: 24 }} />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <T size={30} weight="800" style={{ marginTop: 6 }}>Which language do you want to learn?</T>
            <T muted size={16} style={{ marginTop: 6, marginBottom: 18 }}>
              These language packs are available. Your primary language is not listed.
            </T>
            <LearnLanguagePicker known={known} value={learn} onChange={setLearn} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              <Button title="Back" variant="secondary" onPress={() => setStep(1)} style={{ flex: 1 }} />
              <Button title="Continue" disabled={!learn} onPress={() => setStep(3)} style={{ flex: 2 }} />
            </View>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <T size={30} weight="800" style={{ marginTop: 6 }}>Set up your lessons</T>

            <T weight="700" size={18} style={{ marginTop: 24, marginBottom: 10 }}>My level</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {LEVELS.map((l) => (
                <Chip key={l} label={l} selected={level === l} onPress={() => setLevel(l)} />
              ))}
            </View>
            <T muted size={13}>Not sure? Start with A1 - you can change it later in Settings.</T>

            <T weight="700" size={18} style={{ marginTop: 24, marginBottom: 10 }}>New words per day</T>
            <View style={{ flexDirection: 'row' }}>
              {DAILY_GOALS.map((g) => (
                <Chip key={g} label={String(g)} selected={goal === g} onPress={() => setGoal(g)} />
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 28 }}>
              <Button title="Back" variant="secondary" disabled={installing} onPress={() => setStep(2)} style={{ flex: 1 }} />
              <Button title={installing ? 'Downloading…' : 'Download & start'} loading={installing} onPress={start} style={{ flex: 2 }} />
            </View>
            {installing ? <T muted size={13} style={{ marginTop: 10, textAlign: 'center' }}>Downloading your language pack. This happens once - afterwards the app works offline.</T> : null}

            <T muted size={13} style={{ textAlign: 'center', marginTop: 22 }}>
              By continuing you agree to the{' '}
              <T size={13} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)}>Terms of Use</T>
              {' '}and have read the{' '}
              <T size={13} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>Privacy Policy</T>.
            </T>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
