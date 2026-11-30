-- =============================================================================
-- LIFTR — 06. Notifications push (Expo Push via Edge Function « push-dispatch »)
-- =============================================================================
set check_function_bodies = off;

create extension if not exists pg_net with schema extensions;

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null,
  device_name text,
  app_version text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint push_tokens_platform check (platform in ('ios', 'android', 'web')),
  constraint push_tokens_format check (token ~ '^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$'),
  constraint push_tokens_device_name check (device_name is null or char_length(device_name) <= 100),
  constraint push_tokens_app_version check (app_version is null or char_length(app_version) <= 32)
);
create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
create policy push_tokens_select_own on public.push_tokens
  for select to authenticated using (user_id = (select auth.uid()));
create policy push_tokens_delete_own on public.push_tokens
  for delete to authenticated using (user_id = (select auth.uid()));
revoke insert, update on public.push_tokens from anon, authenticated;

-- Enregistre le jeton de l'appareil pour l'utilisateur courant. Un même appareil
-- passé à un autre compte est réattribué (jamais de push vers l'ancien compte).
create or replace function public.register_push_token(
  p_token text, p_platform text, p_device_name text default null, p_app_version text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  insert into public.push_tokens (token, user_id, platform, device_name, app_version)
  values (p_token, v_me, p_platform, left(p_device_name, 100), left(p_app_version, 32))
  on conflict (token) do update set
    user_id = excluded.user_id,
    platform = excluded.platform,
    device_name = excluded.device_name,
    app_version = excluded.app_version,
    last_seen_at = now();
  -- Limite raisonnable d'appareils par compte.
  delete from public.push_tokens
   where user_id = v_me
     and token not in (
       select token from public.push_tokens where user_id = v_me order by last_seen_at desc limit 10
     );
end;
$$;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from public.push_tokens where token = p_token and user_id = (select auth.uid());
$$;

-- Envoi asynchrone : la requête HTTP part après le COMMIT (file pg_net).
-- Configuration (production) :
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/push-dispatch', 'push_dispatch_url');
--   select vault.create_secret('<secret aléatoire>', 'push_dispatch_secret');
-- Sans ces secrets, aucun push n'est envoyé (les notifications in-app restent).
create or replace function private.notifications_dispatch_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.push_tokens where user_id = new.recipient_id) then
    return new;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_dispatch_url' limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret' limit 1;
  if v_url is null or v_secret is null then
    return new;
  end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('notification_id', new.id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  -- Un échec de push ne doit jamais bloquer l'action de l'utilisateur.
  raise warning 'push dispatch skipped: %', sqlerrm;
  return new;
end;
$$;

create trigger notifications_dispatch_push
  after insert on public.notifications
  for each row execute function private.notifications_dispatch_push();
