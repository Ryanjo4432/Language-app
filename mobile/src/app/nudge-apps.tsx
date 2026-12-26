import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { IconButton, Loading, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { DISTRACTING_PACKAGES, installedApps } from '../lib/nudges';
import type { LaunchableApp } from '../../modules/norot-usage';

/** Pick the apps NoRot should watch. Suggested (social / video) apps first, then every app with a launcher icon. */
export default function NudgeApps() {
  const router = useRouter();
  const { settings, updateSettings, t } = useApp();
  const [apps, setApps] = useState<LaunchableApp[] | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    installedApps().then(setApps, () => setApps([]));
  }, []);

  const chosen = useMemo(() => new Set(settings.nudgePackages), [settings.nudgePackages]);
  const toggle = (pkg: string) => {
    const next = new Set(chosen);
    if (next.has(pkg)) next.delete(pkg);
    else next.add(pkg);
    void updateSettings({ nudgePackages: [...next] });
  };

  const q = query.trim().toLowerCase();
  const visible = (apps ?? []).filter((a) => !q || a.label.toLowerCase().includes(q) || a.packageName.toLowerCase().includes(q));
  const suggested = visible.filter((a) => DISTRACTING_PACKAGES.includes(a.packageName));
  const others = visible.filter((a) => !DISTRACTING_PACKAGES.includes(a.packageName));

  const row = (a: LaunchableApp) => {
    const on = chosen.has(a.packageName);
    return (
      <Pressable
        key={a.packageName}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        onPress={() => toggle(a.packageName)}
        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}
      >
        <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? theme.primary : theme.muted} />
        <T style={{ marginLeft: 12, flexShrink: 1 }} weight={on ? '700' : '400'}>{a.label}</T>
      </Pressable>
    );
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ padding: 16, paddingBottom: 0 }}>
        <IconButton label={t('common.close')} onPress={() => router.back()}>
          <Ionicons name="close" size={22} color={theme.text} />
        </IconButton>
      </Row>
      <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
        <T size={28} weight="800">{t('nudge.pickTitle')}</T>
        <T muted style={{ marginTop: 6 }}>{t('nudge.pickHint')}</T>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('nudge.search')}
          placeholderTextColor={theme.muted}
          autoCorrect={false}
          style={{
            marginTop: 14, color: theme.text, backgroundColor: theme.surface2, borderRadius: 14,
            paddingHorizontal: 14, paddingVertical: 12, fontSize: 16,
          }}
        />
      </View>
      {apps === null ? (
        <Loading />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {suggested.length ? (
            <>
              <T muted size={12} weight="800" style={{ letterSpacing: 1, marginBottom: 2 }}>{t('nudge.suggested').toUpperCase()}</T>
              {suggested.map(row)}
            </>
          ) : null}
          {others.length ? (
            <>
              <T muted size={12} weight="800" style={{ letterSpacing: 1, marginTop: suggested.length ? 18 : 0, marginBottom: 2 }}>{t('nudge.allApps').toUpperCase()}</T>
              {others.map(row)}
            </>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}
