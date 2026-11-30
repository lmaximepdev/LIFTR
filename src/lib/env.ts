/**
 * Configuration publique de l'application (variables EXPO_PUBLIC_*).
 * Seules des valeurs PUBLIQUES sont autorisées ici : URL du projet et clé
 * « publishable » (ou « anon »). La clé secrète / service_role ne doit JAMAIS
 * être présente dans l'application mobile.
 */
import { z } from 'zod';

const schema = z.object({
  supabaseUrl: z.url(),
  supabaseKey: z.string().min(20),
  easProjectId: z.string().optional(),
});

const raw = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  easProjectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || undefined,
};

const parsed = schema.safeParse(raw);

export const envError: string | null = parsed.success
  ? looksLikeSecretKey(raw.supabaseKey)
    ? 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY contains a SECRET key. Use the publishable (or anon) key only.'
    : null
  : 'Missing or invalid EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env and fill it in.';

export const env = {
  supabaseUrl: raw.supabaseUrl ?? 'http://localhost:54321',
  supabaseKey: raw.supabaseKey ?? 'missing-key',
  easProjectId: raw.easProjectId,
};

function looksLikeSecretKey(key: string | undefined): boolean {
  if (!key) return false;
  if (key.startsWith('sb_secret_')) return true;
  // Ancien format JWT : refuse un rôle service_role.
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    const json = JSON.parse(globalThis.atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return json?.role === 'service_role';
  } catch {
    return false;
  }
}
