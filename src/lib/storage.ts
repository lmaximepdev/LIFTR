/**
 * Stockage local persistant (AsyncStorage). Point unique d'accès : pourra être
 * remplacé par MMKV (synchrone, plus rapide) dans un build natif sans toucher
 * au reste de l'application.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage, type StateStorage } from 'zustand/middleware';

export const keyValueStorage: StateStorage = {
  getItem: (name) => AsyncStorage.getItem(name),
  setItem: (name, value) => AsyncStorage.setItem(name, value),
  removeItem: (name) => AsyncStorage.removeItem(name),
};

/** Stockage JSON pour les stores Zustand persistés. */
export const zustandStorage = createJSONStorage(() => keyValueStorage);

export const STORAGE_KEYS = {
  preferences: 'liftr.preferences.v1',
  activeWorkout: 'liftr.active-workout.v1',
  syncQueue: 'liftr.sync-queue.v1',
  reminders: 'liftr.reminders.v1',
} as const;

/** Efface les données locales liées au compte (déconnexion / suppression). */
export async function clearAccountScopedStorage() {
  await AsyncStorage.multiRemove([STORAGE_KEYS.activeWorkout, STORAGE_KEYS.syncQueue]);
}
