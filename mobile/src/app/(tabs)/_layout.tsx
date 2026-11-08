import React from 'react';
import { ColorValue, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { theme } from '../../components/ui';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (on: IconName, off: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? on : off} size={25} color={color as string} />;
  };

/** Floating pill tab bar. Screens keep ~110px of bottom padding so nothing hides behind it. */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#fff',
        tabBarInactiveTintColor: theme.muted,
        tabBarShowLabel: false,
        tabBarStyle: {
          position: 'absolute',
          left: 28,
          right: 28,
          bottom: 22,
          height: 64,
          borderRadius: 32,
          backgroundColor: theme.card,
          borderTopWidth: 0,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.border,
          elevation: 12,
          paddingBottom: 0,
          paddingTop: 0,
        },
        tabBarItemStyle: { height: 64, justifyContent: 'center' },
        sceneStyle: { backgroundColor: theme.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: icon('flame', 'flame-outline') }} />
      <Tabs.Screen name="weeks" options={{ title: 'Weeks', tabBarIcon: icon('albums', 'albums-outline') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings', 'settings-outline') }} />
    </Tabs>
  );
}
