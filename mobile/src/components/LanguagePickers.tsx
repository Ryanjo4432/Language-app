import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { PackSummary, api } from '../lib/api';
import { FALLBACK_UI_LANGUAGES } from '../lib/config';
import { Button, Card, Chip, Loading, Row, T, useTheme } from './ui';

const nameOf = (code: string) => FALLBACK_UI_LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Step 1: "What is your primary language?" - the languages the explanations can be shown in (from the server). */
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
  const t = useTheme();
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
        <T weight="700">Couldn't load the language list</T>
        <T muted size={14} style={{ marginTop: 4, marginBottom: 12 }}>Check your internet connection and try again.</T>
        <Button title="Try again" onPress={load} />
      </Card>
    );
  }
  if (!packs) return <Loading text="Loading available languages…" />;
  if (!packs.length) {
    return (
      <Card>
        <T weight="700">No language packs available yet</T>
        <T muted size={14} style={{ marginTop: 4 }}>New languages are added regularly. Please check back soon.</T>
      </Card>
    );
  }
  return (
    <View>
      {packs.map((p) => {
        const selected = value === p.language;
        return (
          <Pressable
            key={p.language}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(p.language)}
            style={{ marginBottom: 10 }}
          >
            <Card style={{ borderWidth: 2, borderColor: selected ? t.primary : t.border }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flexShrink: 1 }}>
                  <T size={20} weight="800">{p.nativeName}</T>
                  <T muted size={14}>{p.name}</T>
                </View>
                <T size={22}>{selected ? '✅' : '⬇️'}</T>
              </Row>
              <T muted size={13} style={{ marginTop: 8 }}>
                {p.total.toLocaleString()} words · {Object.keys(p.levels).sort()[0]}–{Object.keys(p.levels).sort().slice(-1)[0]} · {formatSize(p.sizeBytes)} download
              </T>
              {!p.complete ? (
                <T size={12} style={{ marginTop: 4, color: t.gold }}>
                  Explanations will be in {nameOf(p.explanationLanguage)} for now - your language is coming.
                </T>
              ) : null}
            </Card>
          </Pressable>
        );
      })}
    </View>
  );
}
