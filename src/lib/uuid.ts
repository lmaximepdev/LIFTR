import * as Crypto from 'expo-crypto';

/** UUID v4 généré sur l'appareil (identifiants idempotents pour le hors-ligne). */
export function uuid(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    return globalThis.crypto.randomUUID();
  }
}
