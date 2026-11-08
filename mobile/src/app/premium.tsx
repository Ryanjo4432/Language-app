import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Button, Card, Row, Screen, T } from '../components/ui';
import { useApp } from '../lib/app-context';
import { LEGAL } from '../lib/config';
import { PremiumOffer, buyPremium, getPremiumOffer, purchasesConfigured, restorePurchases } from '../lib/purchases';

export default function Premium() {
  const router = useRouter();
  const { isPremium, markPremium, t } = useApp();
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
            {loading ? null : offer ? (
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
          <T size={12} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)}>{t('set.terms')}</T>
          {' · '}
          <T size={12} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>{t('set.privacyPolicy')}</T>
        </T>
        <Button title={t('common.close')} variant="ghost" onPress={() => router.back()} style={{ marginTop: 10 }} />
      </ScrollView>
    </Screen>
  );
}
