// Client REST minimal pour les Edge Functions (sans dépendance npm) :
// PostgREST, Auth Admin et Storage, avec la clé secrète du serveur.
import { requireEnv } from './http.ts';

export class SupabaseRest {
  readonly url: string;
  private readonly key: string;

  constructor() {
    this.url = requireEnv('SUPABASE_URL').replace(/\/$/, '');
    this.key = requireEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY');
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, ...extra };
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${this.url}${path}`, {
      ...init,
      headers: this.headers({ 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Supabase ${init.method ?? 'GET'} ${path} failed (${res.status}): ${text}`);
    return (text ? JSON.parse(text) : null) as T;
  }

  /** Utilisateur correspondant au jeton d'accès fourni (vérifié par le serveur Auth). */
  async getUserFromToken(accessToken: string): Promise<{ id: string; email?: string } | null> {
    const res = await fetch(`${this.url}/auth/v1/user`, {
      headers: { apikey: this.key, Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    return (await res.json()) as { id: string; email?: string };
  }

  deleteUser(userId: string) {
    return this.request<unknown>(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  }

  select<T>(table: string, query: string) {
    return this.request<T[]>(`/rest/v1/${table}?${query}`);
  }

  update(table: string, query: string, values: Record<string, unknown>) {
    return this.request<unknown>(`/rest/v1/${table}?${query}`, {
      method: 'PATCH',
      body: JSON.stringify(values),
      headers: { Prefer: 'return=minimal' },
    });
  }

  remove(table: string, query: string) {
    return this.request<unknown>(`/rest/v1/${table}?${query}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  }

  listObjects(bucket: string, prefix: string, offset = 0, limit = 1000) {
    return this.request<{ name: string; id: string | null }[]>(`/storage/v1/object/list/${bucket}`, {
      method: 'POST',
      body: JSON.stringify({ prefix, limit, offset, sortBy: { column: 'name', order: 'asc' } }),
    });
  }

  removeObjects(bucket: string, paths: string[]) {
    return this.request<unknown>(`/storage/v1/object/${bucket}`, {
      method: 'DELETE',
      body: JSON.stringify({ prefixes: paths }),
    });
  }
}

/** Filtre PostgREST « in » correctement échappé. */
export const inList = (values: string[]) => `in.(${values.map((v) => `"${v.replace(/"/g, '\\"')}"`).join(',')})`;
