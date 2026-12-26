import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';

/** Opened by the blocker (norot://blocked?site=...) right after it left a blocked page. */
export default function Blocked() {
  const { site } = useLocalSearchParams<{ site?: string }>();
  const router = useRouter();
  const { settings, t } = useApp();

  const learn = () => router.replace(settings.onboarded ? '/learn' : '/');
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ flex: 1, padding: 28, justifyContent: 'center', alignItems: 'center' }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: theme.tint, borderWidth: 1, borderColor: theme.tintBorder, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="hand-left" size={44} color={theme.primary} />
        </View>
        <T size={28} weight="800" style={{ marginTop: 22, textAlign: 'center' }}>{t('block.blockedTitle')}</T>
        <T muted size={16} style={{ marginTop: 8, textAlign: 'center' }}>{t('block.blockedBody', { site: site || '' })}</T>
        <View style={{ alignSelf: 'stretch', marginTop: 32 }}>
          <Button title={t('block.learnInstead')} onPress={learn} />
          <Button title={t('common.close')} variant="ghost" onPress={close} style={{ marginTop: 10 }} />
        </View>
      </View>
    </Screen>
  );
}
