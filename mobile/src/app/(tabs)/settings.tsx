import React from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { Button, Card, Chip, Row, Screen, T } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import { openPrivacyOptions } from '../../lib/ads';
import { DAILY_GOALS, FALLBACK_UI_LANGUAGES, LEGAL, LEVELS } from '../../lib/config';

const HOURS = [8, 12, 18, 20, 21];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      <T muted size={12} weight="700" style={{ marginBottom: 8, marginLeft: 4 }}>{title.toUpperCase()}</T>
      <Card>{children}</Card>
    </View>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={{ paddingVertical: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T>{label}</T>
        <T muted>›</T>
      </Row>
    </Pressable>
  );
}

export default function Settings() {
  const router = useRouter();
  const { settings, updateSettings, user, isPremium, deleteAccount, learningName, learningNative } = useApp();
  const open = (url: string) => WebBrowser.openBrowserAsync(url);

  const setReminder = async (p: Parameters<typeof updateSettings>[0]) => {
    const r = await updateSettings(p);
    if (r.reminderDenied) Alert.alert('Notifications are off', 'Allow notifications for this app in your phone settings to get daily reminders.');
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete account?',
      'This permanently deletes your account, progress and week collections from this device and from our servers. A Premium purchase stays linked to your store account and can be restored. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccount();
              router.replace('/');
            } catch {
              Alert.alert('Could not delete', 'Please check your internet connection and try again, or email support.');
            }
          },
        },
      ],
    );

  const privacyChoices = async () => {
    const ok = await openPrivacyOptions();
    if (!ok) Alert.alert('Privacy & ads', 'No ad choices are available on this device right now.');
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <T size={30} weight="800">Settings</T>

        <Section title="Languages">
          <Link label={`I speak: ${FALLBACK_UI_LANGUAGES.find((x) => x.code === settings.uiLang)?.label ?? settings.uiLang}`} onPress={() => router.push({ pathname: '/language', params: { mode: 'known' } })} />
          <Link label={`I'm learning: ${learningNative || '-'}${learningName ? ` (${learningName})` : ''}`} onPress={() => router.push({ pathname: '/language', params: { mode: 'learning' } })} />
        </Section>

        <Section title="Learning">
          <T weight="600">Words per day</T>
          <Row style={{ marginTop: 8 }}>
            {DAILY_GOALS.map((g) => (
              <Chip key={g} label={String(g)} selected={settings.dailyGoal === g} onPress={() => updateSettings({ dailyGoal: g })} />
            ))}
          </Row>
          <T weight="600" style={{ marginTop: 10 }}>Starting level</T>
          <T muted size={13}>Applies to words you have not learned yet.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
            {LEVELS.map((l) => (
              <Chip key={l} label={l} selected={settings.startLevel === l} onPress={() => updateSettings({ startLevel: l })} />
            ))}
          </View>
        </Section>

        <Section title="Daily reminder">
          <Row style={{ justifyContent: 'space-between' }}>
            <T weight="600">Remind me to learn</T>
            <Switch value={settings.reminderOn} onValueChange={(v) => setReminder({ reminderOn: v })} />
          </Row>
          {settings.reminderOn ? (
            <Row style={{ marginTop: 10, flexWrap: 'wrap' }}>
              {HOURS.map((h) => (
                <Chip key={h} label={`${String(h).padStart(2, '0')}:00`} selected={settings.reminderHour === h} onPress={() => setReminder({ reminderHour: h })} />
              ))}
            </Row>
          ) : null}
        </Section>

        <Section title="Premium">
          {isPremium ? <T weight="700">⭐ Premium active - no ads</T> : <Button title="Remove ads · Get Premium" onPress={() => router.push('/premium')} />}
          <Link label="Restore purchases" onPress={() => router.push('/premium')} />
        </Section>

        <Section title="Account">
          <T muted size={13}>Account ID (tap to copy) - needed for support</T>
          <Pressable
            accessibilityRole="button"
            onPress={async () => {
              if (user?.id) {
                await Clipboard.setStringAsync(user.id);
                Alert.alert('Copied', 'Account ID copied to the clipboard.');
              }
            }}
          >
            <T size={13} weight="600" selectable style={{ marginTop: 4 }}>{user?.id ?? 'Offline - not signed in yet'}</T>
          </Pressable>
        </Section>

        <Section title="Privacy & legal">
          <Link label="Privacy & ads choices" onPress={privacyChoices} />
          <Link label="Privacy Policy" onPress={() => open(LEGAL.privacy)} />
          <Link label="Terms of Use" onPress={() => open(LEGAL.terms)} />
          <Link label="Support" onPress={() => open(LEGAL.support)} />
        </Section>

        <View style={{ marginTop: 22 }}>
          <Button title="Delete account" variant="danger" onPress={confirmDelete} />
          <T muted size={11} style={{ textAlign: 'center', marginTop: 14 }}>
            Word frequency data: FrequencyWords by Hermit Dave (from OpenSubtitles), CC BY-SA 4.0.
          </T>
          <T muted size={12} style={{ textAlign: 'center', marginTop: 6 }}>
            Version {Constants.expoConfig?.version ?? '1.0.0'}
          </T>
        </View>
      </ScrollView>
    </Screen>
  );
}
