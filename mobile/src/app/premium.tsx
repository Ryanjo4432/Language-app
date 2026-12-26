import React, { useEffect, useState } from 'react';
import { Alert, Linking, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Card, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import { LEGAL } from '../lib/config';
import { PremiumOffer, buyPremium, getPremiumOffer, purchasesConfigured, restorePurchases } from '../lib/purchases';

/** "1 Your account - 2 Payment" */
function Step({ n, label, state }: { n: number; label: string; state: 'done' | 'now' | 'later' }) {
  return (
    <Row style={{ marginRight: 18, opacity: state === 'later' ? 0.5 : 1 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginRight: 8, backgroundColor: state === 'done' ? theme.goodBg : theme.tint }}>
        <T size={13} weight="800" style={{ color: state === 'done' ? theme.good : theme.accent }}>{state === 'done' ? '✓' : n}</T>
      </View>
      <T size={14} weight="700">{label}</T>
    </Row>
  );
}

/** Premium in two steps: an account (e-mail + password), then the payment in the store's own secure window. */
export default function Premium() {
  const router = useRouter();
  const { isPremium, markPremium, user, t } = useApp();
  const [offer, setOffer] = useState<PremiumOffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getPremiumOffer().then((o) => {
      setOffer(o);
      setLoading(false);
    });
  }, []);

  const buy = async () => {
    if (!offer) return;
    setBusy(true);
    try {
      if (await buyPremium(offer)) {
        await markPremium();
        Alert.alert(t('prem.thanksTitle'), t('prem.thanksBody'), [{ text: t('common.ok'), onPress: () => router.back() }]);
      }
    } catch {
      Alert.alert(t('prem.failedTitle'), t('prem.failedBody'));
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    try {
      if (await restorePurchases()) {
        await markPremium();
        Alert.alert(t('prem.restoredTitle'), t('prem.restoredBody'), [{ text: t('common.ok'), onPress: () => router.back() }]);
      } else {
        Alert.alert(t('prem.nothingTitle'), t('prem.nothingBody'));
      }
    } catch {
      Alert.alert(t('prem.restoreFailedTitle'), t('prem.restoreFailedBody'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: 22 }}>
        <T size={52} style={{ textAlign: 'center', marginTop: 8 }}>⭐</T>
        <T size={30} weight="800" style={{ textAlign: 'center', marginTop: 8 }}>{t('prem.title')}</T>
        <T muted size={16} style={{ textAlign: 'center', marginTop: 6 }}>{t('prem.sub')}</T>

        <Card style={{ marginTop: 24 }}>
          {[t('prem.f1'), t('prem.f2'), t('prem.f3'), t('prem.f4')].map((f) => (
            <Row key={f} style={{ marginVertical: 6, alignItems: 'flex-start' }}>
              <T style={{ color: '#34D399', marginRight: 10 }} weight="800">✓</T>
              <T style={{ flex: 1 }}>{f}</T>
            </Row>
          ))}
        </Card>

        {isPremium ? (
          <Card style={{ marginTop: 20, alignItems: 'center' }}>
            <T weight="700" size={18}>{t('prem.already')}</T>
          </Card>
        ) : (
          <View style={{ marginTop: 22 }}>
            <Row style={{ marginBottom: 14, flexWrap: 'wrap' }}>
              <Step n={1} label={t('prem.step1')} state={user?.email ? 'done' : 'now'} />
              <Step n={2} label={t('prem.step2')} state={user?.email ? 'now' : 'later'} />
            </Row>
            {user?.email ? <T muted size={14} style={{ marginBottom: 12, lineHeight: 20 }}>{t('prem.cardNote')}</T> : null}
            {!user?.email ? (
              <>
                <Button title={t('prem.createAccount')} onPress={() => router.push({ pathname: '/account', params: { next: 'premium' } })} />
                <Button title={t('acc.toLogin')} variant="ghost" onPress={() => router.push({ pathname: '/account', params: { next: 'premium', mode: 'login' } })} style={{ marginTop: 8 }} />
              </>
            ) : loading ? null : offer ? (
              <Button title={t('prem.unlock', { price: offer.price })} onPress={buy} loading={busy} />
            ) : (
              <Card>
                <T weight="700">{t('prem.unavailableTitle')}</T>
                <T muted size={14} style={{ marginTop: 4 }}>
                  {purchasesConfigured()
                    ? t('prem.unavailableStore')
                    : t('prem.unavailableNoStore')}
                </T>
              </Card>
            )}
            <Button title={t('prem.restore')} variant="ghost" onPress={restore} disabled={busy} style={{ marginTop: 8 }} />
          </View>
        )}

        <T muted size={12} style={{ textAlign: 'center', marginTop: 20 }}>
          {t('prem.legal')}{' '}
          <T size={12} style={{ textDecorationLine: 'underline' }} onPress={() => void Linking.openURL(LEGAL.terms)}>{t('set.terms')}</T>
          {' · '}
          <T size={12} style={{ textDecorationLine: 'underline' }} onPress={() => void Linking.openURL(LEGAL.privacy)}>{t('set.privacyPolicy')}</T>
        </T>
        <Button title={t('common.close')} variant="ghost" onPress={() => router.back()} style={{ marginTop: 10 }} />
      </ScrollView>
    </Screen>
  );
}
