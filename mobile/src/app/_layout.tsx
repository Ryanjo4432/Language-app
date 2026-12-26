import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { theme } from '../components/ui';
import { AppProvider, useApp } from '../lib/app-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Navigator() {
  const { ready } = useApp();
  // the app is portrait-only; only the video player unlocks rotation (see video.tsx)
  useEffect(() => {
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }}>
      <Stack.Screen name="premium" options={{ presentation: 'modal' }} />
      <Stack.Screen name="account" options={{ presentation: 'modal' }} />
      <Stack.Screen name="language" options={{ presentation: 'modal' }} />
      <Stack.Screen name="card-edit" options={{ presentation: 'modal' }} />
      <Stack.Screen name="nudge-apps" options={{ presentation: 'modal' }} />
      <Stack.Screen name="blocker" options={{ presentation: 'modal' }} />
      <Stack.Screen name="media" options={{ presentation: 'modal' }} />
      <Stack.Screen name="blocked" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="light" />
        <Navigator />
      </AppProvider>
    </SafeAreaProvider>
  );
}
