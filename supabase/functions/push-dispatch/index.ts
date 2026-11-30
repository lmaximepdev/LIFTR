// Edge Function « push-dispatch » — envoie une notification push via Expo Push.
// Appelée uniquement par la base (trigger + pg_net) avec un secret partagé.
// Respecte les préférences de l'utilisateur par catégorie et nettoie les
// jetons invalides (DeviceNotRegistered).
import { json, safeEqual } from '../_shared/http.ts';
import { buildPushMessage, CATEGORY_BY_TYPE, deepLinkFor } from '../_shared/push-messages.ts';
import { inList, SupabaseRest } from '../_shared/supabase-rest.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const secret = Deno.env.get('PUSH_DISPATCH_SECRET');
  const provided = req.headers.get('x-push-secret') ?? '';
  if (!secret || !safeEqual(provided, secret)) return json({ error: 'unauthorized' }, 401);

  let notificationId: string | undefined;
  try {
    ({ notification_id: notificationId } = await req.json());
  } catch {
    return json({ error: 'invalid_body' }, 400);
  }
  if (!notificationId) return json({ error: 'invalid_body' }, 400);

  const admin = new SupabaseRest();
  interface NotificationRow {
    id: string; recipient_id: string; type: string; entity_type: string | null; entity_id: string | null;
    data: Record<string, unknown> | null; pushed_at: string | null;
    actor: { username: string; display_name: string } | null;
  }
  let notification: NotificationRow | undefined;
  try {
    [notification] = await admin.select<NotificationRow>(
      'notifications',
      `id=eq.${encodeURIComponent(notificationId)}&select=id,recipient_id,type,entity_type,entity_id,data,pushed_at,actor:profiles!notifications_actor_id_fkey(username,display_name)`,
    );
  } catch (error) {
    console.error('push-dispatch lookup failed', error);
    return json({ error: 'lookup_failed' }, 500);
  }
  if (!notification || notification.pushed_at) return json({ skipped: 'not_found_or_already_sent' });

  const category = CATEGORY_BY_TYPE[notification.type] ?? null;
  const [settings] = await admin.select<{ locale: string | null; push_preferences: Record<string, boolean> | null }>(
    'user_settings',
    `user_id=eq.${notification.recipient_id}&select=locale,push_preferences`,
  );
  const preferences = (settings?.push_preferences ?? {}) as Record<string, boolean>;
  if (category && preferences[category] === false) return json({ skipped: 'disabled_by_user' });

  const tokens = await admin.select<{ token: string }>('push_tokens', `user_id=eq.${notification.recipient_id}&select=token`);
  if (!tokens || tokens.length === 0) return json({ skipped: 'no_device' });

  const actor = notification.actor;
  const message = buildPushMessage(notification.type, settings?.locale ?? null, {
    actor: actor?.display_name ?? 'LIFTR',
    data: (notification.data ?? {}) as Record<string, unknown>,
  });
  const url = deepLinkFor(notification.entity_type, notification.entity_id, actor?.username ?? null);

  const messages = tokens.map(({ token }) => ({
    to: token,
    title: message.title,
    body: message.body,
    sound: 'default',
    channelId: 'default',
    data: { notification_id: notification.id, type: notification.type, url },
  }));

  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  const expoToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (expoToken) headers.Authorization = `Bearer ${expoToken}`;

  const response = await fetch(EXPO_PUSH_URL, { method: 'POST', headers, body: JSON.stringify(messages) });
  if (!response.ok) {
    console.error('expo push failed', response.status, await response.text());
    return json({ error: 'expo_push_failed' }, 502);
  }
  const { data: tickets } = (await response.json()) as { data: ExpoTicket[] };

  const invalidTokens = tickets
    .map((ticket, index) => (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? messages[index].to : null))
    .filter((token): token is string => token !== null);
  if (invalidTokens.length > 0) await admin.remove('push_tokens', `token=${inList(invalidTokens)}`);

  await admin.update('notifications', `id=eq.${notification.id}`, { pushed_at: new Date().toISOString() });
  return json({ sent: tickets.filter((t) => t.status === 'ok').length, removed_tokens: invalidTokens.length });
});
