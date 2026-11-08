import React from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { Button, Card, Chip, Row, Screen, T, theme } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import { openPrivacyOptions } from '../../lib/ads';
import { DAILY_GOALS, FALLBACK_UI_LANGUAGES, LEGAL, LEVELS } from '../../lib/config';

const HOURS = [8, 12, 18, 20, 21];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      <T muted size={12} weight="800" style={{ marginBottom: 8, marginLeft: 4, letterSpacing: 1 }}>{title.toUpperCase()}</T>
      <Card>{children}</Card>
    </View>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={{ paddingVertical: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={{ flexShrink: 1 }}>{label}</T>
        <Ionicons name="chevron-forward" size={18} color={theme.muted} />
      </Row>
    </Pressable>
  );
}

export default function Settings() {
  const router = useRouter();
  const { settings, updateSettings, user, isPremium, deleteAccount, learningName, learningNative, t } = useApp();
  const open = (url: string) => WebBrowser.openBrowserAsync(url);

  const setReminder = async (p: Parameters<typeof updateSettings>[0]) => {
    const r = await updateSettings(p);
    if (r.reminderDenied) Alert.alert(t('set.notifOffTitle'), t('set.notifOffBody'));
  };

  const confirmDelete = () =>
    Alert.alert(t('set.deleteTitle'), t('set.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount();
            router.replace('/onboarding'); // back to the very first screen
          } catch {
            Alert.alert(t('set.deleteFailedTitle'), t('set.deleteFailedBody'));
          }
        },
      },
    ]);

  const privacyChoices = async () => {
    const ok = await openPrivacyOptions();
    if (!ok) Alert.alert(t('set.adChoices'), t('set.noAdChoices'));
  };

  const speakLabel = FALLBACK_UI_LANGUAGES.find((x) => x.code === settings.uiLang)?.label ?? settings.uiLang;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <T size={32} weight="800">{t('set.title')}</T>

        <Section title={t('set.languages')}>
          <Link label={t('set.speak', { lang: speakLabel })} onPress={() => router.push({ pathname: '/language', params: { mode: 'known' } })} />
          <Link label={t('set.learning', { lang: `${learningNative || '-'}${learningName ? ` (${learningName})` : ''}` })} onPress={() => router.push({ pathname: '/language', params: { mode: 'learning' } })} />
        </Section>

        <Section title={t('set.learningSection')}>
          <T weight="600">{t('set.perDay')}</T>
          <Row style={{ marginTop: 8 }}>
            {DAILY_GOALS.map((g) => (
              <Chip key={g} label={String(g)} selected={settings.dailyGoal === g} onPress={() => updateSettings({ dailyGoal: g })} />
            ))}
          </Row>
          <T weight="600" style={{ marginTop: 10 }}>{t('set.level')}</T>
          <T muted size={13}>{t('set.levelHint')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
            {LEVELS.map((l) => (
              <Chip key={l} label={l} selected={settings.startLevel === l} onPress={() => updateSettings({ startLevel: l })} />
            ))}
          </View>
        </Section>

        <Section title={t('set.reminder')}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T weight="600" style={{ flexShrink: 1 }}>{t('set.remindMe')}</T>
            <Switch
              value={settings.reminderOn}
              onValueChange={(v) => setReminder({ reminderOn: v })}
              trackColor={{ false: theme.surface2, true: theme.tintBorder }}
              thumbColor={settings.reminderOn ? theme.primary : '#9a9187'}
            />
          </Row>
          {settings.reminderOn ? (
            <Row style={{ marginTop: 10, flexWrap: 'wrap' }}>
              {HOURS.map((h) => (
                <Chip key={h} label={`${String(h).padStart(2, '0')}:00`} selected={settings.reminderHour === h} onPress={() => setReminder({ reminderHour: h })} />
              ))}
            </Row>
          ) : null}
        </Section>

        <Section title={t('set.premium')}>
          {isPremium ? <T weight="700">⭐ {t('set.premiumActive')}</T> : <Button title={t('set.removeAds')} onPress={() => router.push('/premium')} />}
          <Link label={t('set.restore')} onPress={() => router.push('/premium')} />
        </Section>

        <Section title={t('set.account')}>
          <T muted size={13}>{t('set.accountId')}</T>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              if (user?.id) {
                await Clipboard.setStringAsync(user.id);
                Alert.alert(t('set.copied'), t('set.copiedBody'));
              }
            }}
          >
            <T size={13} weight="600" selectable style={{ marginTop: 4 }}>{user?.id ?? t('set.offlineId')}</T>
          </Pressable>
        </Section>

        <Section title={t('set.privacyLegal')}>
          <Link label={t('set.adChoices')} onPress={privacyChoices} />
          <Link label={t('set.privacyPolicy')} onPress={() => open(LEGAL.privacy)} />
          <Link label={t('set.terms')} onPress={() => open(LEGAL.terms)} />
          <Link label={t('set.support')} onPress={() => open(LEGAL.support)} />
        </Section>

        <View style={{ marginTop: 22 }}>
          <Button title={t('set.deleteAccount')} variant="danger" onPress={confirmDelete} />
          <T muted size={11} style={{ textAlign: 'center', marginTop: 14 }}>
            Word frequency data: FrequencyWords by Hermit Dave (from OpenSubtitles), CC BY-SA 4.0.
          </T>
          <T muted size={12} style={{ textAlign: 'center', marginTop: 6 }}>{t('set.version', { v: Constants.expoConfig?.version ?? '1.0.0' })}</T>
        </View>
      </ScrollView>
    </Screen>
  );
}
