/**
 * Stockage de la session Supabase dans le trousseau sécurisé de l'appareil
 * (Keychain iOS / Keystore Android) via expo-secure-store.
 * Les valeurs sont découpées en morceaux (< 2 Ko) car SecureStore limite la
 * taille d'une entrée. Sur le web, repli sur localStorage.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const CHUNK_SIZE = 1800;
const countKey = (key: string) => `${key}.chunks`;
const chunkKey = (key: string, index: number) => `${key}.${index}`;
// SecureStore n'accepte que [A-Za-z0-9._-]
const sanitize = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

const webStorage = {
  getItem: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
  setItem: async (key: string, value: string) => globalThis.localStorage?.setItem(key, value),
  removeItem: async (key: string) => globalThis.localStorage?.removeItem(key),
};

const nativeStorage = {
  async getItem(rawKey: string): Promise<string | null> {
    const key = sanitize(rawKey);
    const count = Number(await SecureStore.getItemAsync(countKey(key)));
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(chunkKey(key, i))));
    if (parts.some((p) => p === null)) return null;
    return parts.join('');
  },
  async setItem(rawKey: string, value: string): Promise<void> {
    const key = sanitize(rawKey);
    await nativeStorage.removeItem(rawKey);
    const chunks = value.match(new RegExp(`[\\s\\S]{1,${CHUNK_SIZE}}`, 'g')) ?? [''];
    await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(chunkKey(key, i), chunk)));
    await SecureStore.setItemAsync(countKey(key), String(chunks.length));
  },
  async removeItem(rawKey: string): Promise<void> {
    const key = sanitize(rawKey);
    const count = Number(await SecureStore.getItemAsync(countKey(key)));
    await Promise.all(Array.from({ length: count || 0 }, (_, i) => SecureStore.deleteItemAsync(chunkKey(key, i))));
    await SecureStore.deleteItemAsync(countKey(key));
  },
};

export const secureSessionStorage = Platform.OS === 'web' ? webStorage : nativeStorage;
