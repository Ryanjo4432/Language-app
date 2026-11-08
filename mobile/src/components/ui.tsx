import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, TextProps, View, ViewStyle, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const light = {
  bg: '#f6f7fb', card: '#ffffff', text: '#161a23', muted: '#667085', border: '#e3e6ee',
  primary: '#2f6fed', primaryText: '#ffffff', good: '#1f9d55', goodBg: '#e3f6ea', bad: '#d64545', badBg: '#fde8e8',
  chip: '#eef1f8', gold: '#f5a524',
};
const dark: typeof light = {
  bg: '#0e1117', card: '#171b24', text: '#eef1f7', muted: '#9aa4b5', border: '#2a303d',
  primary: '#5b8cff', primaryText: '#0e1117', good: '#4cc380', goodBg: '#14301f', bad: '#ff7676', badBg: '#3a1a1a',
  chip: '#222836', gold: '#f5b544',
};
export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

export function Screen({ children, edges = ['top'], style }: { children: React.ReactNode; edges?: ('top' | 'bottom' | 'left' | 'right')[]; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: t.bg }, style]}>
      {children}
    </SafeAreaView>
  );
}

export function T({ children, style, size = 16, weight = '400', muted, ...rest }: TextProps & { size?: number; weight?: '400' | '500' | '600' | '700' | '800'; muted?: boolean }) {
  const t = useTheme();
  return (
    <Text {...rest} style={[{ color: muted ? t.muted : t.text, fontSize: size, fontWeight: weight }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.card, borderRadius: 16, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: t.border }, style]}>{children}</View>;
}

export function Button({
  title, onPress, variant = 'primary', disabled, loading, style,
}: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const bg = variant === 'primary' ? t.primary : variant === 'danger' ? t.bad : variant === 'secondary' ? t.chip : 'transparent';
  const color = variant === 'primary' ? t.primaryText : variant === 'danger' ? '#fff' : variant === 'secondary' ? t.text : t.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        { backgroundColor: bg, paddingVertical: 14, paddingHorizontal: 20, borderRadius: 14, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.45 : pressed ? 0.8 : 1, minHeight: 50 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={color} /> : <Text style={{ color, fontSize: 17, fontWeight: '700' }}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={{ paddingVertical: 10, paddingHorizontal: 16, borderRadius: 999, backgroundColor: selected ? t.primary : t.chip, marginRight: 8, marginBottom: 8 }}
    >
      <Text style={{ color: selected ? t.primaryText : t.text, fontWeight: '600', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function LevelBadge({ level }: { level: string }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.chip, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color: t.primary, fontWeight: '800', fontSize: 12 }}>{level}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export function Loading({ text }: { text?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <ActivityIndicator size="large" />
      {text ? <T muted style={{ marginTop: 12, textAlign: 'center' }}>{text}</T> : null}
    </View>
  );
}
