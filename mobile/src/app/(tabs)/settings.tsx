import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button, Card, Chip, IconButton, Row, Screen, T, theme } from '../../components/ui';
import { useApp } from '../../lib/app-context';
import {
  NUDGE_MINUTES, defaultWatchedPackages, ensureNotificationPermission, hasUsageAccess, nudgesSupported, openUsageAccessSettings, sendTestNudge,
} from '../../lib/nudges';
import { blockerSupported } from '../../lib/blocker';
import { mediaSupported } from '../../lib/media-filter';
import { NoRotUsage, WatchStatus } from '../../../modules/norot-usage';
import { openPrivacyOptions } from '../../lib/ads';
import { AudioStatus, getAudioStatus, openVoiceSettings, speakText } from '../../lib/speech';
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

/** Is the voice for the learned language there and is the sound up? If not: where to switch it on. */
function Pronunciation() {
  const { learningName, learningNative, t } = useApp();
  const [audio, setAudio] = useState<AudioStatus | null>(null);
  const read = useCallback(() => void getAudioStatus().then(setAudio), []);
  useFocusEffect(read);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && read()); // back from the phone's settings
    return () => sub.remove();
  }, [read]);
  if (!audio) return null;

  const voiceOk = audio.voice === 'installed' || audio.voice === 'online';
  const muted = audio.volume === 0;
  const line = (ok: boolean, text: string) => (
    <Row style={{ marginTop: 8, alignItems: 'flex-start' }}>
      <Ionicons name={ok ? 'checkmark-circle' : 'alert-circle'} size={20} color={ok ? theme.good : theme.bad} />
      <T size={15} style={{ marginLeft: 8, flexShrink: 1 }}>{text}</T>
    </Row>
  );
  return (
    <Section title={t('audio.section')}>
      <T weight="700">{voiceOk && !muted ? t('audio.on') : t('audio.off')}</T>
      {line(voiceOk, t(audio.voice === 'installed' ? 'audio.voiceOn' : audio.voice === 'online' ? 'audio.voiceOnline' : 'audio.voiceOff', { lang: learningName }))}
      {audio.volume !== null ? line(!muted, muted ? t('audio.muted') : t('audio.volume', { n: audio.volume })) : null}
      {audio.voice !== 'installed' ? <T muted size={13} style={{ marginTop: 10, lineHeight: 19 }}>{t(Platform.OS === 'android' ? 'audio.howAndroid' : 'audio.howIos')}</T> : null}
      <Row style={{ marginTop: 14, gap: 8, flexWrap: 'wrap' }}>
        <Button
          title={t('audio.test')} variant="secondary" small
          onPress={() => {
            void speakText(learningNative);
            read();
          }}
        />
        <Button title={t('tts.openSettings')} variant="ghost" small onPress={openVoiceSettings} />
      </Row>
    </Section>
  );
}

export default function Settings() {
  const router = useRouter();
  const { settings, updateSettings, user, isPremium, signOut, deleteAccount, learningName, learningNative, t } = useApp();
  const open = (url: string) => void Linking.openURL(url);

  // ---- focus nudges (Android): needs "Usage access" (system screen) + the notification permission
  const [access, setAccess] = useState(hasUsageAccess());
  const waitingForAccess = useRef(false);

  const turnNudgesOn = useCallback(async () => {
    if (!(await ensureNotificationPermission())) {
      Alert.alert(t('set.notifOffTitle'), t('set.notifOffBody'));
      return;
    }
    const chosen = settings.nudgePackages.length ? settings.nudgePackages : await defaultWatchedPackages();
    await updateSettings({ nudgeOn: true, nudgePackages: chosen });
  }, [settings.nudgePackages, updateSettings, t]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      const ok = hasUsageAccess();
      setAccess(ok);
      if (ok && waitingForAccess.current) {
        waitingForAccess.current = false; // the user came back from the system screen with access switched on
        void turnNudgesOn();
      }
    });
    return () => sub.remove();
  }, [turnNudgesOn]);

  const toggleNudges = async (on: boolean) => {
    if (!on) {
      await updateSettings({ nudgeOn: false });
      return;
    }
    if (hasUsageAccess()) {
      setAccess(true);
      await turnNudgesOn();
      return;
    }
    Alert.alert(t('nudge.accessTitle'), t('nudge.accessBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('nudge.openSettings'),
        onPress: () => {
          waitingForAccess.current = true;
          openUsageAccessSettings();
        },
      },
    ]);
  };

  // live status of the background check (refreshed every few seconds while Settings is open)
  const [status, setStatus] = useState<WatchStatus | null>(null);
  useEffect(() => {
    if (!nudgesSupported || !settings.nudgeOn) {
      setStatus(null);
      return;
    }
    const read = () => setStatus(NoRotUsage.getWatchStatus());
    const first = setTimeout(read, 1500); // give a just-started service time for its first check
    const timer = setInterval(read, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [settings.nudgeOn]);

  const setMinutes = (m: number) =>
    updateSettings({ nudgeMinutes: Math.min(NUDGE_MINUTES.max, Math.max(NUDGE_MINUTES.min, Math.round(m))) });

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

  const confirmSignOut = () =>
    Alert.alert(t('acc.signOut'), t('acc.signOutBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('acc.signOut'), onPress: () => void signOut() },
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

        <Pronunciation />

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

        {nudgesSupported ? (
          <Section title={t('nudge.section')}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T weight="600" style={{ flexShrink: 1, paddingRight: 12 }}>{t('nudge.toggle')}</T>
              <Switch
                value={settings.nudgeOn}
                onValueChange={toggleNudges}
                trackColor={{ false: theme.surface2, true: theme.tintBorder }}
                thumbColor={settings.nudgeOn ? theme.primary : '#9a9187'}
              />
            </Row>
            <T muted size={13} style={{ marginTop: 6 }}>{t('nudge.toggleHint')}</T>

            {settings.nudgeOn ? (
              <View style={{ marginTop: 14 }}>
                <T weight="600">{t('nudge.after')}</T>
                <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
                  <IconButton label="-" onPress={() => setMinutes(settings.nudgeMinutes - NUDGE_MINUTES.step)}>
                    <Ionicons name="remove" size={22} color={theme.text} />
                  </IconButton>
                  <T size={22} weight="800">{t('nudge.minutes', { n: settings.nudgeMinutes })}</T>
                  <IconButton label="+" onPress={() => setMinutes(settings.nudgeMinutes + NUDGE_MINUTES.step)}>
                    <Ionicons name="add" size={22} color={theme.text} />
                  </IconButton>
                </Row>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
                  {NUDGE_MINUTES.presets.map((m) => (
                    <Chip key={m} label={t('nudge.minutes', { n: m })} selected={settings.nudgeMinutes === m} onPress={() => setMinutes(m)} />
                  ))}
                </View>
                {status ? (
                  <Row style={{ marginTop: 10 }}>
                    <Ionicons name={status.running ? 'pulse' : 'pause-circle'} size={16} color={status.running ? theme.primary : theme.muted} />
                    <T muted size={13} style={{ marginLeft: 6, flexShrink: 1 }}>
                      {status.running
                        ? t('nudge.statusRunning', { used: Math.floor(status.usedSeconds / 60), total: settings.nudgeMinutes })
                        : t('nudge.statusStopped')}
                    </T>
                  </Row>
                ) : null}
                <Link label={t('nudge.apps', { n: settings.nudgePackages.length })} onPress={() => router.push('/nudge-apps')} />
                <Button title={t('nudge.test')} variant="secondary" small onPress={() => void sendTestNudge(settings.nudgePackages)} />
                <T muted size={12} style={{ marginTop: 10 }}>{t('nudge.batteryHint')}</T>
              </View>
            ) : null}

            <Row style={{ marginTop: 14, justifyContent: 'space-between' }}>
              <Row style={{ flexShrink: 1 }}>
                <Ionicons name={access ? 'checkmark-circle' : 'alert-circle'} size={18} color={access ? theme.primary : theme.muted} />
                <T muted size={13} style={{ marginLeft: 6, flexShrink: 1 }}>{access ? t('nudge.accessOn') : t('nudge.accessOff')}</T>
              </Row>
              {!access ? <Button title={t('nudge.openSettings')} variant="ghost" small onPress={openUsageAccessSettings} /> : null}
            </Row>
            {blockerSupported ? (
              <View style={{ marginTop: 8, borderTopWidth: 1, borderTopColor: theme.border }}>
                <Link label={`🚫  ${t('block.title')}${settings.blockOn && settings.blockRules.length ? ` (${settings.blockRules.length})` : ''}`} onPress={() => router.push('/blocker')} />
                {mediaSupported ? (
                  <Link label={`🖼️  ${t('media.title')}${settings.mediaOn ? ` (${t('media.on')})` : ''}`} onPress={() => router.push('/media')} />
                ) : null}
              </View>
            ) : null}
          </Section>
        ) : null}

        <Section title={t('set.premium')}>
          {isPremium ? <T weight="700">⭐ {t('set.premiumActive')}</T> : <Button title={t('set.removeAds')} onPress={() => router.push('/premium')} />}
          <Link label={t('set.restore')} onPress={() => router.push('/premium')} />
        </Section>

        <Section title={t('set.account')}>
          {user?.email ? (
            <View style={{ marginBottom: 14 }}>
              <T muted size={13}>{t('acc.signedInAs')}</T>
              <T weight="700" style={{ marginTop: 2 }}>{user.email}</T>
              <Button title={t('acc.signOut')} variant="secondary" small onPress={confirmSignOut} style={{ marginTop: 10, alignSelf: 'flex-start' }} />
            </View>
          ) : (
            <View style={{ marginBottom: 14 }}>
              <T muted size={13} style={{ lineHeight: 19 }}>{t('acc.sub')}</T>
              <Row style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
                <Button title={t('acc.signUp')} small onPress={() => router.push('/account')} />
                <Button title={t('acc.login')} variant="secondary" small onPress={() => router.push({ pathname: '/account', params: { mode: 'login' } })} />
              </Row>
            </View>
          )}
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
