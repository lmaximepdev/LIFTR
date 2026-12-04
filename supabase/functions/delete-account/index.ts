// Edge Function « delete-account » — suppression définitive d'un compte (RGPD).
// 1. Authentifie l'appelant avec SON jeton (jamais d'identifiant fourni par le client).
// 2. Supprime réellement tous ses fichiers dans chaque bucket (dossier {uid}/).
// 3. Supprime l'utilisateur Auth : toutes les tables liées sont supprimées en cascade.
// La clé secrète n'existe que dans l'environnement serveur des Edge Functions.
import { corsHeaders, json } from '../_shared/http.ts';
import { SupabaseRest } from '../_shared/supabase-rest.ts';

const BUCKETS = ['avatars', 'post-media', 'coach-videos', 'message-audio', 'checkin-photos'];

async function listAllPaths(admin: SupabaseRest, bucket: string, prefix: string): Promise<string[]> {
  const paths: string[] = [];
  let offset = 0;
  for (;;) {
    const data = await admin.listObjects(bucket, prefix, offset);
    if (!data || data.length === 0) break;
    for (const item of data) {
      const full = `${prefix}/${item.name}`;
      // Les « dossiers » n'ont pas d'identifiant : on descend récursivement.
      if (item.id === null) paths.push(...(await listAllPaths(admin, bucket, full)));
      else paths.push(full);
    }
    if (data.length < 1000) break;
    offset += data.length;
  }
  return paths;
}

async function removeUserFiles(admin: SupabaseRest, userId: string): Promise<number> {
  let removed = 0;
  for (const bucket of BUCKETS) {
    const paths = await listAllPaths(admin, bucket, userId);
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      await admin.removeObjects(bucket, chunk);
      removed += chunk.length;
    }
  }
  return removed;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'not_authenticated' }, 401);

  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    // corps vide ou invalide
  }
  if (body.confirm !== 'DELETE') return json({ error: 'confirmation_required' }, 400);

  const admin = new SupabaseRest();
  const user = await admin.getUserFromToken(token);
  if (!user) return json({ error: 'not_authenticated' }, 401);
  const userId = user.id;

  try {
    const removedFiles = await removeUserFiles(admin, userId);
    await admin.deleteUser(userId);
    return json({ deleted: true, removed_files: removedFiles });
  } catch (error) {
    console.error('delete-account failed', userId, error);
    return json({ error: 'deletion_failed' }, 500);
  }
});
