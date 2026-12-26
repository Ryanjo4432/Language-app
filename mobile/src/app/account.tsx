import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, IconButton, Row, Screen, T, theme } from '../components/ui';
import { ApiError } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { Key } from '../lib/i18n';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8; // the server checks the same

const input = {
  flex: 1, color: theme.text, fontSize: 17, paddingVertical: 14, paddingHorizontal: 16,
} as const;
const box = { backgroundColor: theme.card, borderRadius: 18, borderWidth: 1, borderColor: theme.border, marginTop: 8 } as const;

function errorKey(e: unknown): Key {
  if (!(e instanceof ApiError)) return 'acc.errOffline';
  if (e.status === 429) return 'acc.errTooMany';
  if (e.message === 'email_taken') return 'acc.errTaken';
  if (e.message === 'invalid_login') return 'acc.errLogin';
  if (e.message === 'bad_request') return 'acc.errEmail';
  return 'acc.errOther';
}

/** Sign up / log in with e-mail and password. `next=premium` is the first step of buying Premium. */
export default function Account() {
  const { next, mode } = useLocalSearchParams<{ next?: string; mode?: 'login' }>();
  const router = useRouter();
  const { signUp, signIn, t } = useApp();
  const [login, setLogin] = useState(mode === 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);

  const submit = async () => {
    if (busy) return;
    if (!EMAIL.test(email.trim())) return setError('acc.errEmail');
    if (password.length < (login ? 1 : MIN_PASSWORD)) return setError('acc.errShort');
    setBusy(true);
    setError(null);
    try {
      await (login ? signIn : signUp)(email.trim(), password);
      setPassword('');
      router.back(); // to Premium (which now shows the payment step) or Settings
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Row style={{ padding: 16, paddingBottom: 0 }}>
          <IconButton label={t('common.close')} onPress={() => router.back()}>
            <Ionicons name="close" size={22} color={theme.text} />
          </IconButton>
        </Row>
        <ScrollView contentContainerStyle={{ padding: 22 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <T size={30} weight="800">{login ? t('acc.login') : t('acc.signUp')}</T>
          <T muted style={{ marginTop: 6, lineHeight: 22 }}>{next === 'premium' ? t('acc.subPremium') : t('acc.sub')}</T>

          <T weight="600" style={{ marginTop: 24 }}>{t('acc.email')}</T>
          <View style={box}>
            <TextInput
              value={email} onChangeText={setEmail} accessibilityLabel={t('acc.email')} style={input} selectionColor={theme.primary}
              keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" maxLength={254}
            />
          </View>
          <T weight="600" style={{ marginTop: 16 }}>{t('acc.password')}</T>
          <Row style={box}>
            <TextInput
              value={password} onChangeText={setPassword} accessibilityLabel={t('acc.password')} style={input} selectionColor={theme.primary}
              secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} maxLength={128} onSubmitEditing={submit} returnKeyType="done"
              autoComplete={login ? 'current-password' : 'new-password'} textContentType={login ? 'password' : 'newPassword'}
            />
            <View style={{ paddingHorizontal: 14 }}>
              <Ionicons
                name={visible ? 'eye-off' : 'eye'} size={22} color={theme.muted} suppressHighlighting
                accessibilityRole="button" accessibilityLabel={t('acc.showPassword')} onPress={() => setVisible(!visible)}
              />
            </View>
          </Row>
          {!login ? <T muted size={13} style={{ marginTop: 8, lineHeight: 19 }}>{t('acc.passwordHint', { n: MIN_PASSWORD })}</T> : null}
          {error ? <T style={{ marginTop: 14, color: theme.bad }} accessibilityLiveRegion="polite">{t(error)}</T> : null}

          <Button title={login ? t('acc.login') : t('acc.signUp')} onPress={submit} loading={busy} style={{ marginTop: 22 }} />
          <Button
            title={login ? t('acc.toSignUp') : t('acc.toLogin')} variant="ghost" disabled={busy} style={{ marginTop: 8 }}
            onPress={() => {
              setLogin(!login);
              setError(null);
            }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
