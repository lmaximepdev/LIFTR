import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { AppError } from '@/lib/errors';
import { resolveLanguage } from '@/lib/i18n';
import { clearAccountScopedStorage } from '@/lib/storage';
import { supabase } from '@/services/supabase/client';
import { usePreferences } from '@/features/settings/preferences-store';
import { LEGAL } from '@/constants/legal';

/** URL de retour des e-mails (confirmation, mot de passe) vers l'application. */
export function authRedirect(path: string) {
  return Linking.createURL(path);
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw error;
}

export interface SignUpInput {
  email: string;
  password: string;
  username: string;
  displayName: string;
}

/** Retourne true si une confirmation par e-mail est nécessaire. */
export async function signUp(input: SignUpInput): Promise<{ needsConfirmation: boolean }> {
  const preferences = usePreferences.getState();
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      emailRedirectTo: authRedirect('/auth/callback'),
      data: {
        username: input.username.trim().toLowerCase(),
        display_name: input.displayName.trim(),
        locale: resolveLanguage(preferences.language),
        units: preferences.units,
        terms_version: LEGAL.termsVersion,
        privacy_version: LEGAL.privacyVersion,
        age_confirmed: true,
        min_age: String(LEGAL.minimumAge),
      },
    },
  });
  if (error) throw error;
  // Supabase ne révèle pas si l'e-mail existe déjà (identities vides) : on le signale proprement.
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    throw new AppError('emailTaken');
  }
  return { needsConfirmation: !data.session };
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_username_available', { p_username: username });
  if (error) throw error;
  return data === true;
}

export async function requestPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: authRedirect('/reset-password'),
  });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

/**
 * Échange le code PKCE reçu par lien profond (confirmation d'e-mail,
 * réinitialisation) contre une session. Le code n'est valable que sur
 * l'appareil qui a initié la demande.
 */
export async function exchangeAuthCode(params: { code?: string; error_description?: string }) {
  if (params.error_description) throw new AppError('linkInvalid', params.error_description);
  if (!params.code) throw new AppError('linkInvalid');
  const { error } = await supabase.auth.exchangeCodeForSession(params.code);
  if (error) throw new AppError('linkInvalid', error.message, error);
}

export async function signOut() {
  await unregisterCurrentPushToken();
  await supabase.auth.signOut();
  await clearAccountScopedStorage();
}

/** Suppression définitive du compte (Edge Function serveur, RGPD). */
export async function deleteAccount() {
  const { error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } });
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  await clearAccountScopedStorage();
}

let currentPushToken: string | null = null;
export function rememberPushToken(token: string | null) {
  currentPushToken = token;
}

async function unregisterCurrentPushToken() {
  if (!currentPushToken || Platform.OS === 'web') return;
  await supabase.rpc('unregister_push_token', { p_token: currentPushToken }).then(() => undefined, () => undefined);
  currentPushToken = null;
}
