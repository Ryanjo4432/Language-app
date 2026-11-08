import { Platform } from 'react-native';

const fallback = Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || fallback).replace(/\/$/, '');

// Public pages served by the backend (also used in the store listings)
export const LEGAL = {
  privacy: `${API_URL}/privacy`,
  terms: `${API_URL}/terms`,
  deleteAccount: `${API_URL}/delete-account`,
  support: `${API_URL}/support`,
};

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type Level = (typeof LEVELS)[number];
export const DAILY_GOALS = [10, 20, 30] as const;

/** An interstitial ad is shown to free users after this many new words. */
export const ADS_EVERY_N_WORDS = 10;

/** Used only when the server list cannot be loaded (offline first start). The real list comes from GET /v1/languages. */
export const FALLBACK_UI_LANGUAGES: { code: string; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'pt', label: 'Português' },
  { code: 'it', label: 'Italiano' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'ru', label: 'Русский' },
  { code: 'ar', label: 'العربية' },
  { code: 'hi', label: 'हिन्दी' },
];
