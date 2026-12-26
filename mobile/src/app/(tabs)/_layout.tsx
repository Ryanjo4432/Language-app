import React from 'react';
import { ColorValue, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Tabs } from 'expo-router';
import { theme } from '../../components/ui';
import { useApp } from '../../lib/app-context';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const icon = (on: IconName, off: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? on : off} size={24} color={color as string} />;
  };

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** Floating pill. Every item is centred both ways inside the 64px bar. Screens keep ~120px of bottom padding. */
function FloatingTabBar({ state, descriptors, navigateToTab, insets }: TabBarProps) {
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 10) + 8, alignItems: 'center' }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          height: 64,
          width: '88%',
          maxWidth: 440,
          paddingHorizontal: 8,
          borderRadius: 32,
          backgroundColor: theme.card,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.border,
          elevation: 12,
        }}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = state.index === index;
          const color = focused ? '#fff' : theme.muted;
          const onPress = () => {
            if (!focused) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={typeof options.title === 'string' ? options.title : route.name}
              onPress={onPress}
              style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{ width: 54, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? theme.tint : 'transparent' }}>
                {options.tabBarIcon?.({ focused, color, size: 24 })}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { settings, ready, t } = useApp();
  // after "Delete account" (or before the first onboarding) every tab sends the user back to the onboarding
  if (ready && !settings.onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs tabBar={(props) => <FloatingTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.bg } }}>
      <Tabs.Screen name="index" options={{ title: t('tab.today'), tabBarIcon: icon('flame', 'flame-outline') }} />
      <Tabs.Screen name="weeks" options={{ title: t('tab.weeks'), tabBarIcon: icon('albums', 'albums-outline') }} />
      <Tabs.Screen name="cards" options={{ title: t('tab.cards'), tabBarIcon: icon('copy', 'copy-outline') }} />
      <Tabs.Screen name="settings" options={{ title: t('tab.settings'), tabBarIcon: icon('settings', 'settings-outline') }} />
    </Tabs>
  );
}
