/**
 * Disponibilité d'un pseudo, vérifiée côté serveur avec anti-rebond.
 * L'état affiché est DÉRIVÉ : seul le résultat de la requête est mémorisé,
 * associé au pseudo vérifié (jamais d'état périmé pour un autre pseudo).
 * Le serveur reste l'autorité finale (contrainte d'unicité en base).
 */
import { useEffect, useState } from 'react';

import { useDebouncedValue } from '@/hooks/useDebouncedValue';

import { isUsernameAvailable } from './api';
import { USERNAME_REGEX } from './schemas';

export type UsernameAvailability = 'empty' | 'unchanged' | 'checking' | 'invalid' | 'available' | 'taken' | 'unknown';

export function useUsernameAvailability(input: string, current?: string): UsernameAvailability {
  const normalized = input.trim().toLowerCase();
  const candidate = useDebouncedValue(normalized, 400);
  const [result, setResult] = useState<{ username: string; available: boolean | null } | null>(null);
  const shouldCheck = candidate !== '' && candidate !== current && USERNAME_REGEX.test(candidate);

  useEffect(() => {
    if (!shouldCheck) return;
    let cancelled = false;
    isUsernameAvailable(candidate)
      .then((available) => {
        if (!cancelled) setResult({ username: candidate, available });
      })
      .catch(() => {
        if (!cancelled) setResult({ username: candidate, available: null });
      });
    return () => {
      cancelled = true;
    };
  }, [candidate, shouldCheck]);

  if (normalized === '') return 'empty';
  if (current !== undefined && normalized === current) return 'unchanged';
  if (candidate !== normalized) return 'checking'; // saisie en cours
  if (!USERNAME_REGEX.test(candidate)) return 'invalid';
  if (result?.username !== candidate) return 'checking';
  if (result.available === null) return 'unknown'; // réseau indisponible : le serveur tranchera
  return result.available ? 'available' : 'taken';
}
