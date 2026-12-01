/**
 * Préférences locales de l'appareil (persistées). Les réglages liés au compte
 * (unités, thème, langue) sont aussi synchronisés avec `user_settings`.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { STORAGE_KEYS, zustandStorage } from '@/lib/storage';
import type { ThemePreference } from '@/theme/tokens';

export type LanguagePreference = 'system' | 'fr' | 'en';
export type Units = 'kg' | 'lb';

export interface PreferencesState {
  theme: ThemePreference;
  language: LanguagePreference;
  units: Units;
  /** Repos par défaut (secondes) quand l'exercice n'en définit pas. */
  defaultRestSeconds: number;
  /** Garder l'écran allumé pendant une séance. */
  keepScreenAwake: boolean;
  haptics: boolean;
  /** Démarrer automatiquement le chrono de repos après une série validée. */
  autoStartRestTimer: boolean;
  /** Proposer de noter le ressenti (RPE 0–10) après chaque série validée. */
  askRpe: boolean;
  /** Silhouette des schémas musculaires (retour n°26). */
  bodyFigure: 'male' | 'female';
  setTheme: (theme: ThemePreference) => void;
  setLanguage: (language: LanguagePreference) => void;
  setUnits: (units: Units) => void;
  setDefaultRestSeconds: (seconds: number) => void;
  setKeepScreenAwake: (value: boolean) => void;
  setHaptics: (value: boolean) => void;
  setAutoStartRestTimer: (value: boolean) => void;
  setAskRpe: (value: boolean) => void;
  setBodyFigure: (value: 'male' | 'female') => void;
}

export const usePreferences = create<PreferencesState>()(
  persist(
    (set) => ({
      theme: 'system',
      language: 'system',
      units: 'kg',
      defaultRestSeconds: 90,
      keepScreenAwake: true,
      haptics: true,
      autoStartRestTimer: true,
      askRpe: true,
      bodyFigure: 'male',
      setTheme: (theme) => set({ theme }),
      setLanguage: (language) => set({ language }),
      setUnits: (units) => set({ units }),
      setDefaultRestSeconds: (defaultRestSeconds) =>
        set({ defaultRestSeconds: Math.min(Math.max(Math.round(defaultRestSeconds), 0), 3600) }),
      setKeepScreenAwake: (keepScreenAwake) => set({ keepScreenAwake }),
      setHaptics: (haptics) => set({ haptics }),
      setAutoStartRestTimer: (autoStartRestTimer) => set({ autoStartRestTimer }),
      setAskRpe: (askRpe) => set({ askRpe }),
      setBodyFigure: (bodyFigure) => set({ bodyFigure }),
    }),
    { name: STORAGE_KEYS.preferences, storage: zustandStorage, version: 1 },
  ),
);
