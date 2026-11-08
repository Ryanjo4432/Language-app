import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, TextProps, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';

// One dark, warm design: charcoal background, soft amber glow, amber -> orange gradient for the important things,
// big rounded cards with hairline borders.
export const theme = {
  bg: '#0E0C0A',
  card: '#191613',
  surface2: '#25211D',
  chip: '#26221E',
  text: '#F9F5EE',
  muted: '#A99F92',
  border: 'rgba(255,236,210,0.09)',
  primary: '#F59E0B',
  primaryText: '#FFFFFF',
  accent: '#FBBF24', // icons / small highlights on dark
  good: '#34D399',
  goodBg: 'rgba(52,211,153,0.14)',
  bad: '#FB7185',
  badBg: 'rgba(251,113,133,0.14)',
  gold: '#FBBF24',
  tint: 'rgba(245,158,11,0.16)',
  tintBorder: 'rgba(245,158,11,0.45)',
  // deep amber -> orange: white text stays readable on it
  gradient: ['#C2610C', '#E0680F', '#EA4F1A'] as const,
  gradientSoft: ['rgba(217,119,6,0.42)', 'rgba(234,88,12,0.24)', 'rgba(220,38,38,0.14)'] as const,
};
export type Theme = typeof theme;
export const useTheme = (): Theme => theme;

export function Screen({ children, edges = ['top'], style }: { children: React.ReactNode; edges?: ('top' | 'bottom' | 'left' | 'right')[]; style?: StyleProp<ViewStyle> }) {
  return (
    <SafeAreaView edges={edges} style={[{ flex: 1, backgroundColor: theme.bg }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(217,119,6,0.26)', 'rgba(234,88,12,0.07)', 'rgba(14,12,10,0)']}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 360 }}
      />
      {children}
    </SafeAreaView>
  );
}

export function T({ children, style, size = 16, weight = '400', muted, ...rest }: TextProps & { size?: number; weight?: '400' | '500' | '600' | '700' | '800'; muted?: boolean }) {
  return (
    <Text {...rest} style={[{ color: muted ? theme.muted : theme.text, fontSize: size, fontWeight: weight }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ backgroundColor: theme.card, borderRadius: 24, padding: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border }, style]}>{children}</View>
  );
}

/** Hero card with the purple -> pink gradient. */
export function GradientCard({ children, style, soft }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; soft?: boolean }) {
  return (
    <LinearGradient
      colors={soft ? theme.gradientSoft : theme.gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ borderRadius: 28, padding: 22, overflow: 'hidden', borderWidth: soft ? StyleSheet.hairlineWidth : 0, borderColor: theme.border }, style]}
    >
      {children}
    </LinearGradient>
  );
}

export function Button({
  title, onPress, variant = 'primary', disabled, loading, style, small,
}: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'light'; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const color = variant === 'light' ? '#9A3E08' : variant === 'ghost' ? theme.primary : variant === 'danger' ? '#FFD5DB' : theme.text;
  const base: ViewStyle = {
    minHeight: small ? 40 : 54,
    paddingHorizontal: small ? 16 : 22,
    borderRadius: small ? 14 : 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  };
  const bg =
    variant === 'secondary' ? { backgroundColor: theme.surface2, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border }
    : variant === 'danger' ? { backgroundColor: theme.badBg, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(251,113,133,0.4)' }
    : variant === 'light' ? { backgroundColor: '#FFFFFF' }
    : variant === 'ghost' ? { backgroundColor: 'transparent' }
    : {};
  const label = loading ? <ActivityIndicator color={variant === 'primary' ? '#fff' : color} /> : <Text style={{ color: variant === 'primary' ? '#fff' : color, fontSize: small ? 15 : 17, fontWeight: '700' }}>{title}</Text>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [base, bg, { opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, style]}
    >
      {variant === 'primary' ? (
        <LinearGradient colors={['#D97706', '#EA580C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      ) : null}
      {label}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={{
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 999,
        backgroundColor: selected ? theme.tint : theme.chip,
        borderWidth: 1,
        borderColor: selected ? theme.primary : 'transparent',
        marginRight: 8,
        marginBottom: 8,
      }}
    >
      <Text style={{ color: selected ? '#fff' : theme.muted, fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function LevelBadge({ level }: { level: string }) {
  return (
    <View style={{ borderColor: theme.tintBorder, borderWidth: 1, backgroundColor: theme.tint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 12 }}>{level}</Text>
    </View>
  );
}

export function ProgressBar({ value, style, color = '#fff', track = 'rgba(255,255,255,0.16)' }: { value: number; style?: StyleProp<ViewStyle>; color?: string; track?: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={[{ height: 8, borderRadius: 4, backgroundColor: track, overflow: 'hidden' }, style]}>
      <View style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

/** Round bordered icon button (back / close / bell), like in the reference design. */
export function IconButton({ children, onPress, label, size = 44 }: { children: React.ReactNode; onPress: () => void; label: string; size?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={10}
      style={({ pressed }) => ({
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: theme.card, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, opacity: pressed ? 0.7 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export function Loading({ text }: { text?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <ActivityIndicator size="large" color={theme.primary} />
      {text ? <T muted style={{ marginTop: 12, textAlign: 'center' }}>{text}</T> : null}
    </View>
  );
}
