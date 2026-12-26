import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Chip, IconButton, Row, Screen, T, theme } from '../components/ui';
import { useApp } from '../lib/app-context';
import {
  AddChoice, BlockRule, PRESETS, choicesFor, isBlockerEnabled, openAccessibilitySettings, presetOn, ruleKey, rulesFor,
} from '../lib/blocker';

/** Block list: quick picks (Instagram Reels, YouTube Shorts, TikTok ...) plus any address the user adds. */
export default function Blocker() {
  const router = useRouter();
  const { settings, updateSettings, t } = useApp();
  const [access, setAccess] = useState(isBlockerEnabled());
  const [input, setInput] = useState('');
  const [choice, setChoice] = useState<AddChoice>('under');
  const waiting = useRef(false);
  const rules = settings.blockRules;

  const turnOn = useCallback(() => updateSettings({ blockOn: true }), [updateSettings]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      const ok = isBlockerEnabled();
      setAccess(ok);
      if (ok && waiting.current) {
        waiting.current = false;
        void turnOn();
      }
    });
    return () => sub.remove();
  }, [turnOn]);

  const askAccess = () =>
    Alert.alert(t('block.accessTitle'), t('block.accessBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('nudge.openSettings'),
        onPress: () => {
          waiting.current = true;
          openAccessibilitySettings();
        },
      },
    ]);

  const toggle = async (on: boolean) => {
    if (!on) return void updateSettings({ blockOn: false });
    if (isBlockerEnabled()) {
      setAccess(true);
      return void turnOn();
    }
    askAccess();
  };

  const setRules = (next: BlockRule[]) => {
    const seen = new Set<string>();
    const unique = next.filter((r) => (seen.has(ruleKey(r)) ? false : (seen.add(ruleKey(r)), true)));
    // adding something to the list switches blocking on (when Accessibility is already allowed)
    void updateSettings({ blockRules: unique, ...(unique.length > rules.length && access ? { blockOn: true } : {}) });
  };

  const togglePreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id)!;
    if (presetOn(p, rules)) {
      const drop = new Set(p.rules.map(ruleKey));
      setRules(rules.filter((r) => !drop.has(ruleKey(r))));
    } else {
      setRules([...rules, ...p.rules]);
    }
  };

  const parsed = input.trim() ? choicesFor(input) : null;
  const selected: AddChoice = parsed && parsed.options.includes(choice) ? choice : parsed?.options[0] ?? 'site';

  const add = () => {
    if (!parsed) return Alert.alert(t('block.addTitle'), t('block.invalid'));
    const add = rulesFor(input, selected);
    const have = new Set(rules.map(ruleKey));
    if (add.every((r) => have.has(ruleKey(r)))) return Alert.alert(t('block.addTitle'), t('block.exists'));
    setRules([...rules, ...add]);
    setInput('');
    setChoice('under');
  };

  // rules that come from a preset that is switched on are shown as that preset, not in "Your list"
  const presetKeys = new Set(PRESETS.filter((p) => presetOn(p, rules)).flatMap((p) => p.rules.map(ruleKey)));
  const custom = rules.filter((r) => !presetKeys.has(ruleKey(r)));

  const optionLabel = (o: AddChoice) =>
    o === 'under' ? t('block.optUnder', { path: `${parsed!.host}${parsed!.firstSegment}` }) : o === 'exact' ? t('block.optExact') : t('block.optSite', { site: parsed!.host });

  return (
    <Screen edges={['top', 'bottom']}>
      <Row style={{ padding: 16, paddingBottom: 0 }}>
        <IconButton label={t('common.close')} onPress={() => router.back()}>
          <Ionicons name="close" size={22} color={theme.text} />
        </IconButton>
      </Row>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <T size={28} weight="800">{t('block.title')}</T>
        <T muted style={{ marginTop: 6 }}>{t('block.sub')}</T>

        <Card style={{ marginTop: 18 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T weight="700" style={{ flexShrink: 1, paddingRight: 12 }}>{t('block.toggle')}</T>
            <Switch
              value={settings.blockOn && access}
              onValueChange={toggle}
              trackColor={{ false: theme.surface2, true: theme.tintBorder }}
              thumbColor={settings.blockOn && access ? theme.primary : '#9a9187'}
            />
          </Row>
          <Row style={{ marginTop: 12, justifyContent: 'space-between' }}>
            <Row style={{ flexShrink: 1 }}>
              <Ionicons name={access ? 'checkmark-circle' : 'alert-circle'} size={18} color={access ? theme.primary : theme.muted} />
              <T muted size={13} style={{ marginLeft: 6, flexShrink: 1 }}>{access ? t('block.accessOn') : t('block.accessOff')}</T>
            </Row>
            {!access ? <Button title={t('nudge.openSettings')} variant="ghost" small onPress={askAccess} /> : null}
          </Row>
          {!access ? <T muted size={12} style={{ marginTop: 8 }}>{t('block.restrictedHint')}</T> : null}
        </Card>

        <T muted size={12} weight="800" style={{ marginTop: 24, marginBottom: 8, marginLeft: 4, letterSpacing: 1 }}>{t('block.quick').toUpperCase()}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {PRESETS.map((p) => (
            <Chip key={p.id} label={p.whole ? t('block.whole', { name: p.name }) : p.name} selected={presetOn(p, rules)} onPress={() => togglePreset(p.id)} />
          ))}
        </View>
        <T muted size={12} style={{ marginTop: 6 }}>{t('block.inAppNote')}</T>

        <T muted size={12} weight="800" style={{ marginTop: 24, marginBottom: 8, marginLeft: 4, letterSpacing: 1 }}>{t('block.addTitle').toUpperCase()}</T>
        <Card>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={t('block.placeholder')}
            placeholderTextColor={theme.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="done"
            onSubmitEditing={add}
            style={{ color: theme.text, backgroundColor: theme.surface2, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16 }}
          />
          {parsed && parsed.options.length > 1 ? (
            <View style={{ marginTop: 10 }}>
              {parsed.options.map((o) => (
                <Pressable key={o} accessibilityRole="radio" accessibilityState={{ checked: selected === o }} onPress={() => setChoice(o)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
                  <Ionicons name={selected === o ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected === o ? theme.primary : theme.muted} />
                  <T style={{ marginLeft: 10, flexShrink: 1 }}>{optionLabel(o)}</T>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Button title={t('block.add')} onPress={add} disabled={!input.trim()} style={{ marginTop: 12 }} />
        </Card>

        <T muted size={12} weight="800" style={{ marginTop: 24, marginBottom: 8, marginLeft: 4, letterSpacing: 1 }}>{t('block.yourList').toUpperCase()}</T>
        <Card>
          {custom.length === 0 ? (
            <T muted>{t('block.empty')}</T>
          ) : (
            custom.map((r) => (
              <Row key={ruleKey(r)} style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
                <View style={{ flexShrink: 1, paddingRight: 10 }}>
                  <T weight="700" numberOfLines={1}>{r.host + r.path}</T>
                  <T muted size={12}>{!r.path ? t('block.ruleSite') : r.exact ? t('block.ruleExact') : t('block.ruleUnder')}</T>
                </View>
                <IconButton label={t('common.delete')} size={38} onPress={() => setRules(rules.filter((x) => ruleKey(x) !== ruleKey(r)))}>
                  <Ionicons name="trash-outline" size={18} color={theme.muted} />
                </IconButton>
              </Row>
            ))
          )}
        </Card>
      </ScrollView>
    </Screen>
  );
}
