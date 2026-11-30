-- =============================================================================
-- LIFTR — 01. Fondations : extensions, schéma privé, profils, réglages,
-- consentements RGPD, rôles, notifications.
-- =============================================================================
set check_function_bodies = off;

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- Schéma privé : helpers RLS, triggers, calculs. NON exposé par l'API REST,
-- donc impossible à appeler directement depuis l'application.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
create type public.visibility as enum ('public', 'followers', 'private');
create type public.app_role as enum ('admin', 'moderator');
create type public.moderation_status as enum ('visible', 'hidden', 'removed');
create type public.notification_type as enum (
  'follow', 'follow_request', 'follow_accepted',
  'like', 'comment', 'comment_reply',
  'coach_request', 'coach_invite', 'coach_accepted',
  'program_assigned', 'program_updated',
  'video_submitted', 'video_feedback', 'video_reviewed',
  'challenge_invite', 'challenge_started', 'challenge_completed',
  'friend_record', 'achievement_unlocked', 'system'
);

-- -----------------------------------------------------------------------------
-- Utilitaires
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- unaccent immuable (utilisable dans les index de recherche)
create or replace function private.f_unaccent(text)
returns text
language sql
immutable parallel safe strict
set search_path = ''
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

-- Échappe les jokers LIKE (%, _, \) d'une saisie utilisateur
create or replace function private.escape_like(p text)
returns text
language sql
immutable parallel safe strict
set search_path = ''
as $$ select replace(replace(replace(p, '\', '\\'), '%', '\%'), '_', '\_') $$;

create or replace function private.is_reserved_username(p text)
returns boolean
language sql
immutable parallel safe
set search_path = ''
as $$
  select p = any (array[
    'admin', 'administrator', 'root', 'support', 'help', 'liftr', 'liftrapp',
    'official', 'team', 'staff', 'moderator', 'mod', 'system', 'api', 'www',
    'settings', 'explore', 'login', 'signin', 'signup', 'about', 'privacy',
    'terms', 'security', 'null', 'undefined', 'coach', 'coaches', 'me'
  ]);
$$;

-- Limitation de débit générique : lève 'rate_limited' si l'utilisateur a déjà
-- créé p_max lignes dans la fenêtre donnée.
create or replace function private.enforce_rate_limit(
  p_table regclass, p_user_column text, p_user uuid, p_max integer, p_window interval
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if p_user is null then
    return;
  end if;
  execute format(
    'select count(*) from %s where %I = $1 and created_at > now() - $2',
    p_table, p_user_column
  ) into v_count using p_user, p_window;
  if v_count >= p_max then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'Too many requests, please slow down.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Profils
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null,
  bio text,
  avatar_path text,
  banner_path text,
  is_private boolean not null default false,
  is_coach boolean not null default false,
  followers_count integer not null default 0,
  following_count integer not null default 0,
  workouts_count integer not null default 0,
  posts_count integer not null default 0,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$'),
  constraint profiles_username_not_reserved check (not private.is_reserved_username(username)),
  constraint profiles_display_name_length check (char_length(btrim(display_name)) between 1 and 50),
  constraint profiles_bio_length check (bio is null or char_length(bio) <= 300),
  constraint profiles_avatar_path_owned check (avatar_path is null or avatar_path like (id::text || '/%')),
  constraint profiles_banner_path_owned check (banner_path is null or banner_path like (id::text || '/%'))
);

create unique index profiles_username_key on public.profiles (username);
create index profiles_username_trgm_idx on public.profiles using gin (username extensions.gin_trgm_ops);
create index profiles_display_name_trgm_idx on public.profiles
  using gin (private.f_unaccent(lower(display_name)) extensions.gin_trgm_ops);
create index profiles_followers_idx on public.profiles (followers_count desc, id);
create index profiles_created_idx on public.profiles (created_at desc, id);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Réglages utilisateur (privés)
-- -----------------------------------------------------------------------------
create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  units text not null default 'kg',
  locale text,
  theme text not null default 'system',
  default_post_visibility public.visibility not null default 'public',
  workouts_visibility public.visibility not null default 'followers',
  records_visibility public.visibility not null default 'followers',
  body_metrics_visibility public.visibility not null default 'private',
  allow_comparisons boolean not null default true,
  discoverable boolean not null default true,
  push_preferences jsonb not null default
    '{"social": true, "comments": true, "coaching": true, "programs": true, "challenges": true, "friend_activity": false}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_settings_units check (units in ('kg', 'lb')),
  constraint user_settings_theme check (theme in ('system', 'dark', 'light')),
  constraint user_settings_locale check (locale is null or locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  constraint user_settings_push_object check (jsonb_typeof(push_preferences) = 'object')
);

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Consentements (preuve RGPD : document, version, date)
-- -----------------------------------------------------------------------------
create table public.user_consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  document text not null,
  version text not null,
  accepted_at timestamptz not null default now(),
  constraint user_consents_document check (document in ('terms', 'privacy', 'age')),
  constraint user_consents_version check (char_length(version) between 1 and 32)
);
create index user_consents_user_idx on public.user_consents (user_id, document, accepted_at desc);

-- -----------------------------------------------------------------------------
-- Rôles applicatifs (modération). Attribués uniquement côté serveur.
-- -----------------------------------------------------------------------------
create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function private.has_role(p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = p_role
  );
$$;

create or replace function private.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role in ('admin', 'moderator')
  );
$$;

-- -----------------------------------------------------------------------------
-- Notifications in-app (le push est déclenché séparément, cf. migration push)
-- -----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  entity_type text,
  entity_id uuid,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_data_object check (jsonb_typeof(data) = 'object')
);

create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc, id desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;
create index notifications_actor_idx on public.notifications (actor_id) where actor_id is not null;

-- Déduplication : une seule notification par (destinataire, type, acteur, objet)
-- pour les événements répétables (like/unlike/like ne renotifie pas).
create unique index notifications_dedup_idx
  on public.notifications (recipient_id, type, actor_id, entity_id) nulls not distinct
  where type in (
    'follow', 'follow_request', 'follow_accepted', 'like',
    'coach_request', 'coach_invite', 'coach_accepted',
    'challenge_invite', 'challenge_started', 'challenge_completed',
    'achievement_unlocked', 'friend_record', 'program_assigned'
  );

-- Regroupement : les retours vidéo non lus d'une même soumission sont agrégés.
create unique index notifications_video_feedback_agg_idx
  on public.notifications (recipient_id, entity_id)
  where type = 'video_feedback' and read_at is null;

-- Crée (ou ravive) une notification. Ignore l'auto-notification et les paires bloquées.
create or replace function private.notify(
  p_recipient uuid,
  p_actor uuid,
  p_type public.notification_type,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_recipient is null or p_recipient = p_actor then
    return;
  end if;
  if p_actor is not null and private.is_blocked_pair(p_recipient, p_actor) then
    return;
  end if;
  if not exists (select 1 from public.profiles where id = p_recipient) then
    return;
  end if;

  if p_type = 'video_feedback' then
    insert into public.notifications (recipient_id, actor_id, type, entity_type, entity_id, data)
    values (p_recipient, p_actor, p_type, p_entity_type, p_entity_id,
            coalesce(p_data, '{}'::jsonb) || jsonb_build_object('count', 1))
    on conflict (recipient_id, entity_id) where type = 'video_feedback' and read_at is null
    do update set
      data = public.notifications.data
        || jsonb_build_object('count', coalesce((public.notifications.data ->> 'count')::integer, 1) + 1),
      created_at = now();
    return;
  end if;

  if p_type in (
    'follow', 'follow_request', 'follow_accepted', 'like',
    'coach_request', 'coach_invite', 'coach_accepted',
    'challenge_invite', 'challenge_started', 'challenge_completed',
    'achievement_unlocked', 'friend_record', 'program_assigned'
  ) then
    insert into public.notifications (recipient_id, actor_id, type, entity_type, entity_id, data)
    values (p_recipient, p_actor, p_type, p_entity_type, p_entity_id, coalesce(p_data, '{}'::jsonb))
    on conflict (recipient_id, type, actor_id, entity_id)
      where type in (
        'follow', 'follow_request', 'follow_accepted', 'like',
        'coach_request', 'coach_invite', 'coach_accepted',
        'challenge_invite', 'challenge_started', 'challenge_completed',
        'achievement_unlocked', 'friend_record', 'program_assigned'
      )
    do update set created_at = now(), read_at = null, data = excluded.data;
    return;
  end if;

  insert into public.notifications (recipient_id, actor_id, type, entity_type, entity_id, data)
  values (p_recipient, p_actor, p_type, p_entity_type, p_entity_id, coalesce(p_data, '{}'::jsonb));
end;
$$;

-- -----------------------------------------------------------------------------
-- Création automatique du profil à l'inscription
-- -----------------------------------------------------------------------------
create or replace function public.is_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(lower(btrim(p_username)), '') ~ '^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$'
     and not private.is_reserved_username(lower(btrim(p_username)))
     and not exists (select 1 from public.profiles where username = lower(btrim(p_username)));
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_username text := lower(btrim(coalesce(v_meta ->> 'username', '')));
  v_display text := btrim(coalesce(v_meta ->> 'display_name', ''));
  v_locale text := v_meta ->> 'locale';
  v_fallback text := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
begin
  if not public.is_username_available(v_username) then
    v_username := v_fallback;
  end if;
  if char_length(v_display) not between 1 and 50 then
    v_display := v_username;
  end if;
  if v_locale is not null and v_locale !~ '^[a-z]{2}(-[A-Z]{2})?$' then
    v_locale := null;
  end if;

  begin
    insert into public.profiles (id, username, display_name) values (new.id, v_username, v_display);
  exception when unique_violation then
    insert into public.profiles (id, username, display_name) values (new.id, v_fallback, v_display);
  end;

  insert into public.user_settings (user_id, locale, units)
  values (new.id, v_locale, case when v_meta ->> 'units' = 'lb' then 'lb' else 'kg' end);

  if coalesce(v_meta ->> 'terms_version', '') <> '' then
    insert into public.user_consents (user_id, document, version)
    values (new.id, 'terms', left(v_meta ->> 'terms_version', 32));
  end if;
  if coalesce(v_meta ->> 'privacy_version', '') <> '' then
    insert into public.user_consents (user_id, document, version)
    values (new.id, 'privacy', left(v_meta ->> 'privacy_version', 32));
  end if;
  if v_meta ->> 'age_confirmed' = 'true' then
    insert into public.user_consents (user_id, document, version)
    values (new.id, 'age', left(coalesce(v_meta ->> 'min_age', '16'), 32));
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Enregistre un nouveau consentement (ex. nouvelle version des CGU)
create or replace function public.record_consent(p_document text, p_version text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.user_consents (user_id, document, version)
  values ((select auth.uid()), p_document, p_version);
end;
$$;

-- -----------------------------------------------------------------------------
-- Helpers de blocage (la table public.blocks est créée dans la migration
-- « social » ; les corps de fonctions ne sont résolus qu'à l'exécution).
-- -----------------------------------------------------------------------------
create or replace function private.has_blocked(p_blocker uuid, p_blocked uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_blocker is not null and p_blocked is not null and exists (
    select 1 from public.blocks where blocker_id = p_blocker and blocked_id = p_blocked
  );
$$;

create or replace function private.is_blocked_pair(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select a is not null and b is not null and exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.user_consents enable row level security;
alter table public.user_roles enable row level security;
alter table public.notifications enable row level security;

-- Profils : visibles par tout utilisateur connecté, sauf si le propriétaire
-- du profil m'a bloqué. (Je vois toujours les profils que J'AI bloqués,
-- pour pouvoir les débloquer.)
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or not private.has_blocked(id, (select auth.uid())));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (username, display_name, bio, avatar_path, banner_path, is_private, onboarded_at)
  on public.profiles to authenticated;

create policy user_settings_select_own on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy user_settings_update_own on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke insert, update, delete on public.user_settings from anon, authenticated;
grant update (
  units, locale, theme, default_post_visibility, workouts_visibility, records_visibility,
  body_metrics_visibility, allow_comparisons, discoverable, push_preferences
) on public.user_settings to authenticated;

create policy user_consents_select_own on public.user_consents
  for select to authenticated using (user_id = (select auth.uid()));
create policy user_consents_insert_own on public.user_consents
  for insert to authenticated with check (user_id = (select auth.uid()));
revoke update, delete on public.user_consents from anon, authenticated;

create policy user_roles_select_own on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.user_roles from anon, authenticated;

create policy notifications_select_own on public.notifications
  for select to authenticated using (recipient_id = (select auth.uid()));
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications
  for delete to authenticated using (recipient_id = (select auth.uid()));

revoke insert, update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.notifications
     set read_at = now()
   where recipient_id = (select auth.uid())
     and read_at is null
     and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.unread_notifications_count()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::integer from public.notifications
  where recipient_id = (select auth.uid()) and read_at is null;
$$;
