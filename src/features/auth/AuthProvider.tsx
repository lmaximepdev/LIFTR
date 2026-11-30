import type { Session, User } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { setAppLanguage } from '@/lib/i18n';
import { queryKeys } from '@/lib/query-client';
import { unwrap } from '@/lib/errors';
import { supabase } from '@/services/supabase/client';
import type { Tables } from '@/types/database';
import { usePreferences } from '@/features/settings/preferences-store';

export type Profile = Tables<'profiles'>;
export type UserSettings = Tables<'user_settings'>;

interface AuthContextValue {
  initialized: boolean;
  session: Session | null;
  user: User | null;
}

const AuthContext = createContext<AuthContextValue>({ initialized: false, session: null, user: null });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthContextValue>({ initialized: false, session: null, user: null });
  const queryClient = useQueryClient();

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setState({ initialized: true, session: data.session, user: data.session?.user ?? null });
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      setState({ initialized: true, session, user: session?.user ?? null });
      if (event === 'SIGNED_OUT') queryClient.clear();
    });
    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [queryClient]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

/** Identifiant de l'utilisateur connecté (lève une erreur si appelé hors session). */
export function useUserId(): string {
  const { user } = useAuth();
  if (!user) throw new Error('useUserId called without an authenticated user');
  return user.id;
}

export function useMyProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.myProfile(user?.id ?? 'anonymous'),
    enabled: !!user,
    queryFn: async () => unwrap(await supabase.from('profiles').select('*').eq('id', user!.id).single()),
  });
}

export function useMySettings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.mySettings(user?.id ?? 'anonymous'),
    enabled: !!user,
    queryFn: async () => unwrap(await supabase.from('user_settings').select('*').eq('user_id', user!.id).single()),
  });
}

/**
 * Applique les réglages du compte (unités, thème, langue) aux préférences
 * locales quand ils changent côté serveur (connexion sur un nouvel appareil).
 */
export function useSyncAccountPreferences() {
  const { data: settings } = useMySettings();
  const setUnits = usePreferences((s) => s.setUnits);
  const setTheme = usePreferences((s) => s.setTheme);
  const setLanguage = usePreferences((s) => s.setLanguage);
  useEffect(() => {
    if (!settings) return;
    setUnits(settings.units === 'lb' ? 'lb' : 'kg');
    if (settings.theme === 'dark' || settings.theme === 'light' || settings.theme === 'system') setTheme(settings.theme);
    if (settings.locale === 'fr' || settings.locale === 'en') setLanguage(settings.locale);
  }, [settings, setUnits, setTheme, setLanguage]);

  const language = usePreferences((s) => s.language);
  useEffect(() => setAppLanguage(language), [language]);
}

export function useIsOnboarded(): { loading: boolean; onboarded: boolean } {
  const { session } = useAuth();
  const profile = useMyProfile();
  return useMemo(
    () => ({
      loading: !!session && profile.isLoading,
      onboarded: !!profile.data?.onboarded_at,
    }),
    [session, profile.isLoading, profile.data?.onboarded_at],
  );
}
