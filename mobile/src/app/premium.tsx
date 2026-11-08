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
  const { isPremium, markPremium } = useApp();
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
        Alert.alert('Thank you! 🎉', 'Premium is unlocked - no more ads.', [{ text: 'OK', onPress: () => router.back() }]);
      }
    } catch {
      Alert.alert('Purchase failed', 'The purchase could not be completed. You have not been charged. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    setBusy(true);
    try {
      if (await restorePurchases()) {
        await markPremium();
        Alert.alert('Restored', 'Premium has been restored on this device.', [{ text: 'OK', onPress: () => router.back() }]);
      } else {
        Alert.alert('Nothing to restore', 'We could not find a previous Premium purchase for this store account.');
      }
    } catch {
      Alert.alert('Restore failed', 'Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{ padding: 22 }}>
        <T size={52} style={{ textAlign: 'center', marginTop: 8 }}>⭐</T>
        <T size={30} weight="800" style={{ textAlign: 'center', marginTop: 8 }}>Lexi Premium</T>
        <T muted size={16} style={{ textAlign: 'center', marginTop: 6 }}>Learn without interruptions.</T>

        <Card style={{ marginTop: 24 }}>
          {['No ads - ever', 'One-time purchase, no subscription', 'Works on all your devices with the same store account', 'Supports the development of new languages'].map((f) => (
            <Row key={f} style={{ marginVertical: 6, alignItems: 'flex-start' }}>
              <T style={{ color: '#1f9d55', marginRight: 10 }} weight="800">✓</T>
              <T style={{ flex: 1 }}>{f}</T>
            </Row>
          ))}
        </Card>

        {isPremium ? (
          <Card style={{ marginTop: 20, alignItems: 'center' }}>
            <T weight="700" size={18}>You're already Premium 🎉</T>
          </Card>
        ) : (
          <View style={{ marginTop: 22 }}>
            {loading ? null : offer ? (
              <Button title={`Unlock Premium · ${offer.price}`} onPress={buy} loading={busy} />
            ) : (
              <Card>
                <T weight="700">Purchases are not available right now</T>
                <T muted size={14} style={{ marginTop: 4 }}>
                  {purchasesConfigured()
                    ? 'The store did not return the product. Check your connection and try again later.'
                    : 'This build is not connected to the store yet (development build).'}
                </T>
              </Card>
            )}
            <Button title="Restore purchases" variant="ghost" onPress={restore} disabled={busy} style={{ marginTop: 8 }} />
          </View>
        )}

        <T muted size={12} style={{ textAlign: 'center', marginTop: 20 }}>
          Payment is charged to your Apple ID / Google Play account at confirmation. One-time purchase; it does not renew.{' '}
          <T size={12} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.terms)}>Terms</T>
          {' · '}
          <T size={12} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync(LEGAL.privacy)}>Privacy</T>
        </T>
        <Button title="Close" variant="ghost" onPress={() => router.back()} style={{ marginTop: 10 }} />
      </ScrollView>
    </Screen>
  );
}
