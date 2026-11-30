import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import type { LanguagePreference } from '@/features/settings/preferences-store';

import { en } from './locales/en';
import { fr } from './locales/fr';

export const SUPPORTED_LANGUAGES = ['fr', 'en'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function deviceLanguage(): AppLanguage {
  const code = getLocales()[0]?.languageCode ?? 'en';
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(code) ? (code as AppLanguage) : 'en';
}

export function resolveLanguage(preference: LanguagePreference): AppLanguage {
  return preference === 'system' ? deviceLanguage() : preference;
}

if (!i18n.isInitialized) {
  // eslint-disable-next-line import/no-named-as-default-member -- instance i18next par défaut (usage documenté)
  void i18n.use(initReactI18next).init({
    resources: { fr: { translation: fr }, en: { translation: en } },
    lng: deviceLanguage(),
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
}

export function setAppLanguage(preference: LanguagePreference) {
  const lang = resolveLanguage(preference);
  // eslint-disable-next-line import/no-named-as-default-member -- instance i18next par défaut
  if (i18n.language !== lang) void i18n.changeLanguage(lang);
}

export default i18n;
