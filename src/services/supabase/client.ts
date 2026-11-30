import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { env } from '@/lib/env';
import type { Database } from '@/types/database';

import { secureSessionStorage } from './secure-session-storage';

/**
 * Client Supabase unique de l'application. Utilise UNIQUEMENT la clé publique
 * (publishable/anon) : toutes les autorisations sont appliquées côté serveur (RLS).
 */
export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseKey, {
  auth: {
    storage: secureSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
    flowType: 'pkce',
  },
  global: { headers: { 'x-client-info': `liftr-app/${Platform.OS}` } },
});

// Rafraîchit les jetons uniquement quand l'app est au premier plan (recommandation Supabase).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}

export type SupabaseClientType = typeof supabase;
