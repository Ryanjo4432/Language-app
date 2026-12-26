import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PackSummary, api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { FALLBACK_UI_LANGUAGES } from '../lib/config';
import { Button, Card, Chip, Loading, Row, T, theme } from './ui';

const nameOf = (code: string) => FALLBACK_UI_LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Step 1: "What is your primary language?" - the languages the app and the explanations can be shown in (from the server). */
export function KnownLanguagePicker({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const [langs, setLangs] = useState<{ code: string; label: string }[] | null>(null);
  useEffect(() => {
    api
      .languages()
      .then((l) => setLangs(l.filter((x) => x.uiSupported).map((x) => ({ code: x.code, label: x.nativeName }))))
      .catch(() => setLangs(FALLBACK_UI_LANGUAGES));
  }, []);
  if (!langs) return <Loading />;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {langs.map((l) => (
        <Chip key={l.code} label={l.label} selected={value === l.code} onPress={() => onChange(l.code)} />
      ))}
    </View>
  );
}

/**
 * Step 2: "Which language do you want to learn?" - the language packs available on the server,
 * WITHOUT the user's primary language (the server already leaves it out).
 */
export function LearnLanguagePicker({ known, value, onChange }: { known: string; value: string | null; onChange: (code: string) => void }) {
  const { t } = useApp();
  const [packs, setPacks] = useState<PackSummary[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setPacks(null);
    setError(false);
    api
      .packs(known)
      .then((p) => setPacks(p.filter((x) => x.language !== known)))
      .catch(() => setError(true));
  }, [known]);
  useEffect(load, [load]);

  if (error) {
    return (
      <Card>
        <T weight="700">{t('pick.errorTitle')}</T>
        <T muted size={14} style={{ marginTop: 4, marginBottom: 12 }}>{t('pick.errorBody')}</T>
        <Button title={t('common.tryAgain')} onPress={load} />
      </Card>
    );
  }
  if (!packs) return <Loading text={t('pick.loading')} />;
  if (!packs.length) {
    return (
      <Card>
        <T weight="700">{t('pick.noneTitle')}</T>
        <T muted size={14} style={{ marginTop: 4 }}>{t('pick.noneBody')}</T>
      </Card>
    );
  }
  return (
    <View>
      {packs.map((p) => {
        const selected = value === p.language;
        const lv = Object.keys(p.levels).sort();
        return (
          <Pressable key={p.language} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onChange(p.language)} style={{ marginBottom: 10 }}>
            <Card style={{ borderWidth: 2, borderColor: selected ? theme.primary : theme.border }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flexShrink: 1 }}>
                  <T size={20} weight="800">{p.nativeName}</T>
                  <T muted size={14}>{p.name}</T>
                </View>
                <Ionicons name={selected ? 'checkmark-circle' : 'download-outline'} size={26} color={selected ? theme.primary : theme.muted} />
              </Row>
              <T muted size={13} style={{ marginTop: 8 }}>
                {t('pick.meta', { count: p.total.toLocaleString(), levels: `${lv[0]}–${lv[lv.length - 1]}`, size: formatSize(p.sizeBytes) })}
              </T>
              {!p.complete ? <T size={12} style={{ marginTop: 4, color: theme.gold }}>{t('pick.fallbackNote', { lang: nameOf(p.explanationLanguage) })}</T> : null}
            </Card>
          </Pressable>
        );
      })}
    </View>
  );
}
