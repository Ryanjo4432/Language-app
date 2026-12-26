import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Card, IconButton, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { MEDIA_TARGETS, getMediaStatus, isMediaFilterAllowed, prepareMediaFilter } from '../lib/media-filter';

/** "Hide pictures & videos": the chosen apps load text only (YouTube: videos still play, pictures are gone). */
export default function Media() {
  const router = useRouter();
  const { settings, updateSettings, t } = useApp();
  const [status, setStatus] = useState(getMediaStatus());
  const waiting = useRef(false);

  const turnOn = useCallback(() => updateSettings({ mediaOn: true }), [updateSettings]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active' || !waiting.current) return;
      waiting.current = false;
      if (isMediaFilterAllowed()) void turnOn();
      else Alert.alert(t('media.title'), t('media.denied'));
    });
    return () => sub.remove();
  }, [turnOn, t]);

  // live status (running + how many picture / video requests were stopped)
  useEffect(() => {
    const id = setInterval(() => setStatus(getMediaStatus()), 1500);
    return () => clearInterval(id);
  }, []);

  /** Switches the filter on: right away if Android already allowed the VPN, otherwise after its dialog. */
  const toggle = (on: boolean, apps = settings.mediaApps) => {
    if (!on) return void updateSettings({ mediaOn: false });
    if (apps.length === 0) return Alert.alert(t('media.title'), t('media.pickApp'));
    if (isMediaFilterAllowed()) return void turnOn();
    Alert.alert(t('media.vpnTitle'), t('media.vpnBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('media.continue'),
        onPress: () => {
          if (prepareMediaFilter()) return void turnOn(); // already allowed
          waiting.current = true; // Android shows its "Connection request" dialog
        },
      },
    ]);
  };

  const toggleApp = (id: string) => {
    const next = settings.mediaApps.includes(id) ? settings.mediaApps.filter((x) => x !== id) : [...settings.mediaApps, id];
    void updateSettings({ mediaApps: next, ...(next.length === 0 ? { mediaOn: false } : {}) });
    // ticking an app means "hide it": switch the filter on as well
    if (!settings.mediaOn && next.length > settings.mediaApps.length) toggle(true, next);
  };

  const on = settings.mediaOn;

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ padding: 16, paddingBottom: 0 }}>
        <IconButton label={t('common.close')} onPress={() => router.back()}>
          <Ionicons name="close" size={22} color={theme.text} />
        </IconButton>
      </Row>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
        <T size={28} weight="800">{t('media.title')}</T>
        <T muted style={{ marginTop: 6 }}>{t('media.sub')}</T>

        <Card style={{ marginTop: 18 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T weight="700" style={{ flexShrink: 1, paddingRight: 12 }}>{t('media.toggle')}</T>
            <Switch
              value={on}
              onValueChange={toggle}
              trackColor={{ false: theme.surface2, true: theme.tintBorder }}
              thumbColor={on ? theme.primary : '#9a9187'}
            />
          </Row>
          {on ? (
            <Row style={{ marginTop: 12 }}>
              <Ionicons name={status.running ? 'checkmark-circle' : 'alert-circle'} size={18} color={status.running ? theme.primary : theme.muted} />
              <T muted size={13} style={{ marginLeft: 6, flexShrink: 1 }}>
                {status.running ? t('media.running', { n: status.blocked }) : t('media.notRunning')}
              </T>
            </Row>
          ) : null}
        </Card>

        <T muted size={12} weight="800" style={{ marginTop: 24, marginBottom: 8, marginLeft: 4, letterSpacing: 1 }}>{t('media.apps').toUpperCase()}</T>
        <Card>
          {MEDIA_TARGETS.map((target, i) => {
            const picked = settings.mediaApps.includes(target.id);
            return (
              <Pressable
                key={target.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: picked }}
                onPress={() => toggleApp(target.id)}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: theme.border }}
              >
                <Ionicons name={picked ? 'checkbox' : 'square-outline'} size={22} color={picked ? theme.primary : theme.muted} />
                <View style={{ marginLeft: 12, flexShrink: 1 }}>
                  <T weight="700">{target.name}</T>
                  <T muted size={12}>{target.keepsVideo ? t('media.keepsVideo') : t('media.textOnly')}</T>
                </View>
              </Pressable>
            );
          })}
        </Card>

        <Card style={{ marginTop: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flexShrink: 1, paddingRight: 12 }}>
              <T weight="700">{t('media.browsers')}</T>
              <T muted size={12}>{t('media.browsersNote')}</T>
            </View>
            <Switch
              value={settings.mediaBrowsers}
              onValueChange={(v) => void updateSettings({ mediaBrowsers: v })}
              trackColor={{ false: theme.surface2, true: theme.tintBorder }}
              thumbColor={settings.mediaBrowsers ? theme.primary : '#9a9187'}
            />
          </Row>
        </Card>

        <T muted size={12} style={{ marginTop: 16 }}>{t('media.restartHint')}</T>
        <T muted size={12} style={{ marginTop: 8 }}>{t('media.vpnHint')}</T>
      </ScrollView>
    </Screen>
  );
}
