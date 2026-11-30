-- =============================================================================
-- LIFTR — 04. Médias (références indépendantes du fournisseur), stockage,
-- publications, likes, commentaires, enregistrements, signalements,
-- fil d'actualité, Explorer, recherche, profils.
-- =============================================================================
set check_function_bodies = off;

create type public.media_kind as enum ('image', 'video');
create type public.media_status as enum ('pending', 'processing', 'ready', 'failed');
create type public.post_type as enum (
  'workout', 'personal_record', 'photo', 'video', 'progress', 'challenge_completed', 'text'
);
create type public.report_target as enum ('post', 'comment', 'profile', 'video_comment');
create type public.report_reason as enum (
  'spam', 'harassment', 'hate', 'nudity', 'violence', 'self_harm',
  'dangerous_advice', 'impersonation', 'intellectual_property', 'other'
);
create type public.report_status as enum ('open', 'reviewing', 'resolved', 'dismissed');

-- =============================================================================
-- Médias : la base ne stocke que des métadonnées et une référence
-- (fournisseur, bucket, chemin). Jamais le fichier lui-même.
-- =============================================================================
create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  provider text not null default 'supabase',
  bucket text not null,
  object_path text not null,
  kind public.media_kind not null,
  mime_type text not null,
  size_bytes bigint,
  width integer,
  height integer,
  duration_ms integer,
  thumbnail_path text,
  status public.media_status not null default 'ready',
  created_at timestamptz not null default now(),
  constraint media_provider check (provider in ('supabase', 'bunny', 'cloudflare')),
  constraint media_path_owned check (object_path like (owner_id::text || '/%')),
  constraint media_thumbnail_owned check (thumbnail_path is null or thumbnail_path like (owner_id::text || '/%')),
  constraint media_dimensions check (
    (width is null or width between 1 and 10000) and (height is null or height between 1 and 10000)
  ),
  constraint media_duration check (duration_ms is null or duration_ms between 0 and 3600000),
  unique (provider, bucket, object_path)
);
create index media_assets_owner_idx on public.media_assets (owner_id, created_at desc);
create index media_assets_thumbnail_idx on public.media_assets (bucket, thumbnail_path) where thumbnail_path is not null;

-- Buckets : tous privés sauf avatars/bannières et illustrations d'exercices.
-- Les limites de taille et types MIME sont appliquées par le serveur de stockage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('post-media', 'post-media', false, 52428800,
     array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime']),
  ('coach-videos', 'coach-videos', false, 52428800,
     array['video/mp4', 'video/quicktime', 'image/jpeg']),
  ('exercise-media', 'exercise-media', true, 10485760,
     array['image/jpeg', 'image/png', 'image/webp', 'video/mp4'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Enregistre un média après upload : vérifie côté serveur que le fichier existe,
-- qu'il appartient à l'utilisateur, et lit taille/type depuis le stockage.
create or replace function public.register_media(
  p_bucket text,
  p_object_path text,
  p_kind public.media_kind,
  p_width integer default null,
  p_height integer default null,
  p_duration_ms integer default null,
  p_thumbnail_path text default null,
  p_provider text default 'supabase'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_obj record;
  v_id uuid;
  v_mime text;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_bucket not in ('post-media', 'coach-videos') then
    raise exception 'invalid_bucket' using errcode = '22023';
  end if;
  if p_object_path not like (v_me::text || '/%') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_provider <> 'supabase' then
    raise exception 'unsupported_provider' using errcode = '22023';
  end if;

  select o.name, o.metadata into v_obj
  from storage.objects o
  where o.bucket_id = p_bucket and o.name = p_object_path and o.owner_id = v_me::text;
  if v_obj.name is null then
    raise exception 'media_not_found' using errcode = 'P0002';
  end if;

  v_mime := coalesce(v_obj.metadata ->> 'mimetype', '');
  if (p_kind = 'image' and v_mime not like 'image/%') or (p_kind = 'video' and v_mime not like 'video/%') then
    raise exception 'media_type_mismatch' using errcode = '22023';
  end if;

  if p_thumbnail_path is not null and not exists (
    select 1 from storage.objects o
    where o.bucket_id = p_bucket and o.name = p_thumbnail_path and o.owner_id = v_me::text
  ) then
    raise exception 'thumbnail_not_found' using errcode = 'P0002';
  end if;

  insert into public.media_assets (
    owner_id, provider, bucket, object_path, kind, mime_type, size_bytes,
    width, height, duration_ms, thumbnail_path, status
  ) values (
    v_me, p_provider, p_bucket, p_object_path, p_kind, v_mime,
    nullif(v_obj.metadata ->> 'size', '')::bigint,
    p_width, p_height, p_duration_ms, p_thumbnail_path, 'ready'
  )
  on conflict (provider, bucket, object_path) do update set
    width = excluded.width, height = excluded.height,
    duration_ms = excluded.duration_ms, thumbnail_path = excluded.thumbnail_path
  returning id into v_id;

  return v_id;
end;
$$;

-- =============================================================================
-- Publications
-- =============================================================================
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  type public.post_type not null,
  body text,
  visibility public.visibility not null default 'public',
  workout_id uuid references public.workouts (id) on delete cascade,
  challenge_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  like_count integer not null default 0,
  comment_count integer not null default 0,
  moderation_status public.moderation_status not null default 'visible',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz,
  search_vector tsvector generated always as (to_tsvector('simple', coalesce(body, ''))) stored,
  constraint posts_body_length check (body is null or char_length(body) <= 2200),
  constraint posts_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint posts_workout_required check (type not in ('workout', 'personal_record') or workout_id is not null),
  constraint posts_text_required check (type <> 'text' or char_length(btrim(coalesce(body, ''))) > 0)
);
create index posts_author_idx on public.posts (author_id, created_at desc, id desc);
create index posts_recent_public_idx on public.posts (created_at desc, id desc)
  where visibility = 'public' and moderation_status = 'visible';
create index posts_popular_idx on public.posts (created_at desc, like_count desc)
  where visibility = 'public' and moderation_status = 'visible';
create index posts_search_idx on public.posts using gin (search_vector);
create unique index posts_one_per_workout_idx on public.posts (workout_id) where type = 'workout';

create trigger posts_set_updated_at
  before update on public.posts
  for each row execute function private.set_updated_at();

create or replace function private.posts_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.workout_id is not null and not exists (
    select 1 from public.workouts where id = new.workout_id and user_id = new.author_id
  ) then
    raise exception 'workout_not_owned' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    perform private.enforce_rate_limit('public.posts'::regclass, 'author_id', new.author_id, 30, interval '1 hour');
    new.like_count := 0;
    new.comment_count := 0;
    new.moderation_status := 'visible';
    new.created_at := now();
  elsif new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

create trigger posts_before_write
  before insert or update on public.posts
  for each row execute function private.posts_before_write();

create or replace function private.posts_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set posts_count = posts_count + 1 where id = new.author_id;
    return new;
  else
    update public.profiles set posts_count = greatest(posts_count - 1, 0) where id = old.author_id;
    delete from public.notifications where entity_type = 'post' and entity_id = old.id;
    return old;
  end if;
end;
$$;

create trigger posts_after_change
  after insert or delete on public.posts
  for each row execute function private.posts_after_change();

create table public.post_media (
  post_id uuid not null references public.posts (id) on delete cascade,
  media_id uuid not null references public.media_assets (id) on delete cascade,
  position smallint not null,
  primary key (post_id, position),
  unique (media_id),
  constraint post_media_position check (position between 0 and 9)
);

-- =============================================================================
-- Interactions
-- =============================================================================
create table public.likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index likes_user_idx on public.likes (user_id, created_at desc);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null,
  reply_count integer not null default 0,
  moderation_status public.moderation_status not null default 'visible',
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint comments_body_length check (char_length(btrim(body)) between 1 and 1000)
);
create index comments_post_idx on public.comments (post_id, created_at, id) where parent_id is null;
create index comments_parent_idx on public.comments (parent_id, created_at, id) where parent_id is not null;
create index comments_author_idx on public.comments (author_id, created_at desc);

create table public.saved_posts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index saved_posts_user_idx on public.saved_posts (user_id, created_at desc);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.report_target not null,
  target_id uuid not null,
  reason public.report_reason not null,
  details text,
  status public.report_status not null default 'open',
  resolution_note text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reports_details_length check (details is null or char_length(details) <= 1000),
  unique (reporter_id, target_type, target_id)
);
create index reports_queue_idx on public.reports (status, created_at);
create index reports_target_idx on public.reports (target_type, target_id);

-- =============================================================================
-- Helpers de visibilité des publications
-- =============================================================================
create or replace function private.can_view_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post_id
      and (
        p.author_id = (select auth.uid())
        or (p.moderation_status = 'visible' and private.can_view_audience(p.author_id, p.visibility))
        or private.is_moderator()
      )
  );
$$;

-- Accès à un fichier du bucket post-media via la publication qui l'utilise.
create or replace function private.can_view_post_media_object(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.media_assets m
    join public.post_media pm on pm.media_id = m.id
    where m.bucket = 'post-media'
      and (m.object_path = p_object_name or m.thumbnail_path = p_object_name)
      and private.can_view_post(pm.post_id)
  );
$$;

-- =============================================================================
-- Triggers des interactions
-- =============================================================================
create or replace function private.likes_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  if tg_op = 'INSERT' then
    update public.posts set like_count = like_count + 1 where id = new.post_id returning author_id into v_author;
    perform private.notify(v_author, new.user_id, 'like', 'post', new.post_id);
    return new;
  else
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
    return old;
  end if;
end;
$$;

create trigger likes_after_change
  after insert or delete on public.likes
  for each row execute function private.likes_after_change();

create or replace function private.comments_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent public.comments;
begin
  perform private.enforce_rate_limit('public.comments'::regclass, 'author_id', new.author_id, 10, interval '1 minute');
  perform private.enforce_rate_limit('public.comments'::regclass, 'author_id', new.author_id, 300, interval '1 day');
  if new.parent_id is not null then
    select * into v_parent from public.comments where id = new.parent_id;
    if v_parent.id is null or v_parent.post_id <> new.post_id then
      raise exception 'invalid_parent' using errcode = '22023';
    end if;
    -- Un seul niveau de réponses : une réponse à une réponse est rattachée à la racine.
    if v_parent.parent_id is not null then
      new.parent_id := v_parent.parent_id;
    end if;
  end if;
  new.body := btrim(new.body);
  new.reply_count := 0;
  new.moderation_status := 'visible';
  new.created_at := now();
  return new;
end;
$$;

create trigger comments_before_insert
  before insert on public.comments
  for each row execute function private.comments_before_insert();

create or replace function private.comments_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.body is distinct from old.body then
    new.body := btrim(new.body);
    new.edited_at := now();
  end if;
  return new;
end;
$$;

create trigger comments_before_update
  before update on public.comments
  for each row execute function private.comments_before_update();

create or replace function private.comments_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post_author uuid;
  v_parent_author uuid;
  v_preview text;
begin
  if tg_op = 'INSERT' then
    update public.posts set comment_count = comment_count + 1 where id = new.post_id
      returning author_id into v_post_author;
    v_preview := left(new.body, 140);
    if new.parent_id is not null then
      update public.comments set reply_count = reply_count + 1 where id = new.parent_id
        returning author_id into v_parent_author;
      perform private.notify(v_parent_author, new.author_id, 'comment_reply', 'post', new.post_id,
                             jsonb_build_object('comment_id', new.id, 'preview', v_preview));
    end if;
    if v_post_author is distinct from v_parent_author then
      perform private.notify(v_post_author, new.author_id, 'comment', 'post', new.post_id,
                             jsonb_build_object('comment_id', new.id, 'preview', v_preview));
    end if;
    return new;
  else
    update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
    if old.parent_id is not null then
      update public.comments set reply_count = greatest(reply_count - 1, 0) where id = old.parent_id;
    end if;
    delete from public.notifications
     where entity_type = 'post' and entity_id = old.post_id
       and type in ('comment', 'comment_reply') and data ->> 'comment_id' = old.id::text;
    return old;
  end if;
end;
$$;

create trigger comments_after_change
  after insert or delete on public.comments
  for each row execute function private.comments_after_change();

create or replace function private.reports_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_open integer;
begin
  -- Masquage automatique préventif au-delà de 5 signalements distincts (en attente de modération).
  select count(*) into v_open from public.reports
   where target_type = new.target_type and target_id = new.target_id and status = 'open';
  if v_open >= 5 then
    if new.target_type = 'post' then
      update public.posts set moderation_status = 'hidden'
       where id = new.target_id and moderation_status = 'visible';
    elsif new.target_type = 'comment' then
      update public.comments set moderation_status = 'hidden'
       where id = new.target_id and moderation_status = 'visible';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.reports_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('public.reports'::regclass, 'reporter_id', new.reporter_id, 30, interval '1 day');
  new.status := 'open';
  new.created_at := now();
  return new;
end;
$$;

create trigger reports_before_insert
  before insert on public.reports
  for each row execute function private.reports_before_insert();

create trigger reports_after_insert
  after insert on public.reports
  for each row execute function private.reports_after_insert();

-- =============================================================================
-- RLS
-- =============================================================================
alter table public.media_assets enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.saved_posts enable row level security;
alter table public.reports enable row level security;

-- Médias : le propriétaire ; les autres via la publication qui les contient
-- (les vidéos de coaching ont leur propre règle, cf. migration coaching).
create policy media_assets_select on public.media_assets
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.post_media pm
      where pm.media_id = media_assets.id and private.can_view_post(pm.post_id)
    )
  );
create policy media_assets_delete_own on public.media_assets
  for delete to authenticated using (owner_id = (select auth.uid()));
revoke insert, update on public.media_assets from anon, authenticated;

create policy posts_select on public.posts
  for select to authenticated
  using (
    author_id = (select auth.uid())
    or (moderation_status = 'visible' and private.can_view_audience(author_id, visibility))
    or private.is_moderator()
  );
create policy posts_insert_own on public.posts
  for insert to authenticated with check (author_id = (select auth.uid()));
create policy posts_update_own on public.posts
  for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy posts_delete on public.posts
  for delete to authenticated using (author_id = (select auth.uid()) or private.is_moderator());

revoke insert, update on public.posts from anon, authenticated;
grant insert (id, author_id, type, body, visibility, workout_id, challenge_id, metadata) on public.posts to authenticated;
grant update (body, visibility) on public.posts to authenticated;

create policy post_media_select on public.post_media
  for select to authenticated using (private.can_view_post(post_id));
create policy post_media_insert_own on public.post_media
  for insert to authenticated
  with check (
    exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid()))
    and exists (select 1 from public.media_assets m where m.id = media_id and m.owner_id = (select auth.uid()))
  );
create policy post_media_delete_own on public.post_media
  for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid())));
revoke update on public.post_media from anon, authenticated;

create policy likes_select on public.likes
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (private.can_view_post(post_id) and not private.is_blocked_pair((select auth.uid()), user_id))
  );
create policy likes_insert_own on public.likes
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_view_post(post_id));
create policy likes_delete_own on public.likes
  for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.likes from anon, authenticated;
revoke insert on public.likes from anon, authenticated;
grant insert (post_id, user_id) on public.likes to authenticated;

create policy comments_select on public.comments
  for select to authenticated
  using (
    author_id = (select auth.uid())
    or (
      moderation_status = 'visible'
      and private.can_view_post(post_id)
      and not private.is_blocked_pair((select auth.uid()), author_id)
    )
    or private.is_moderator()
  );
create policy comments_insert_own on public.comments
  for insert to authenticated
  with check (author_id = (select auth.uid()) and private.can_view_post(post_id));
create policy comments_update_own on public.comments
  for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
-- Supprimer : son commentaire, ou n'importe quel commentaire sur SA publication.
create policy comments_delete on public.comments
  for delete to authenticated
  using (
    author_id = (select auth.uid())
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid()))
    or private.is_moderator()
  );
revoke insert, update on public.comments from anon, authenticated;
grant insert (id, post_id, author_id, parent_id, body) on public.comments to authenticated;
grant update (body) on public.comments to authenticated;

create policy saved_posts_select_own on public.saved_posts
  for select to authenticated using (user_id = (select auth.uid()));
create policy saved_posts_insert_own on public.saved_posts
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_view_post(post_id));
create policy saved_posts_delete_own on public.saved_posts
  for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.saved_posts from anon, authenticated;

create policy reports_select on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()) or private.is_moderator());
create policy reports_insert_own on public.reports
  for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy reports_update_moderators on public.reports
  for update to authenticated using (private.is_moderator()) with check (private.is_moderator());
revoke insert on public.reports from anon, authenticated;
grant insert (reporter_id, target_type, target_id, reason, details) on public.reports to authenticated;

-- =============================================================================
-- Stockage : politiques sur storage.objects
-- Les chemins commencent toujours par l'identifiant du propriétaire : {uid}/...
-- =============================================================================
create policy "avatars: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner can update" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars: authenticated can read" on storage.objects
  for select to authenticated using (bucket_id = 'avatars');

create policy "post-media: owner can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "post-media: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "post-media: visible through post" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'post-media'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or private.can_view_post_media_object(name)
    )
  );

create policy "exercise-media: authenticated can read" on storage.objects
  for select to authenticated using (bucket_id = 'exercise-media');

-- =============================================================================
-- RPC : publications
-- =============================================================================

-- Crée une publication et attache ses médias (déjà enregistrés via register_media).
create or replace function public.create_post(p_post jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid := coalesce((p_post ->> 'id')::uuid, gen_random_uuid());
  v_media jsonb := coalesce(p_post -> 'media_ids', '[]'::jsonb);
  v_visibility public.visibility;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(v_media) <> 'array' or jsonb_array_length(v_media) > 10 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  -- Idempotence (file de synchronisation hors-ligne) : déjà créée ⇒ rien à faire.
  if exists (select 1 from public.posts where id = v_id and author_id = v_me) then
    return v_id;
  end if;

  v_visibility := coalesce(
    (p_post ->> 'visibility')::public.visibility,
    (select default_post_visibility from public.user_settings where user_id = v_me),
    'public'
  );

  insert into public.posts (id, author_id, type, body, visibility, workout_id, challenge_id, metadata)
  values (
    v_id, v_me, (p_post ->> 'type')::public.post_type,
    nullif(btrim(p_post ->> 'body'), ''), v_visibility,
    (p_post ->> 'workout_id')::uuid, (p_post ->> 'challenge_id')::uuid,
    coalesce(p_post -> 'metadata', '{}'::jsonb)
  );

  insert into public.post_media (post_id, media_id, position)
  select v_id, (m.value #>> '{}')::uuid, (m.ord - 1)::smallint
  from jsonb_array_elements(v_media) with ordinality as m(value, ord);

  return v_id;
end;
$$;

-- Champs calculés exposés à PostgREST (sélectionnables comme des colonnes).
create or replace function public.liked_by_me(public.posts)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.likes where post_id = $1.id and user_id = (select auth.uid()));
$$;

create or replace function public.saved_by_me(public.posts)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.saved_posts where post_id = $1.id and user_id = (select auth.uid()));
$$;

-- Fil d'accueil : mes publications + celles des comptes suivis.
-- Pagination par curseur (created_at, id). Stratégie modifiable côté serveur.
create or replace function public.get_home_feed(
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 20
)
returns setof public.posts
language sql
stable
security invoker
set search_path = ''
as $$
  select p.*
  from public.posts p
  where (
      p.author_id = (select auth.uid())
      or p.author_id in (
        select f.following_id from public.follows f
        where f.follower_id = (select auth.uid()) and f.status = 'accepted'
      )
    )
    and p.moderation_status = 'visible'
    and (
      p_cursor_created_at is null
      or (p.created_at, p.id) < (p_cursor_created_at, coalesce(p_cursor_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Publications d'un profil.
create or replace function public.get_user_posts(
  p_user_id uuid,
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 20,
  p_type public.post_type default null
)
returns setof public.posts
language sql
stable
security invoker
set search_path = ''
as $$
  select p.*
  from public.posts p
  where p.author_id = p_user_id
    and (p_type is null or p.type = p_type)
    and (
      p_cursor_created_at is null
      or (p.created_at, p.id) < (p_cursor_created_at, coalesce(p_cursor_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Explorer : publications publiques récentes (comptes publics, hors blocages).
create or replace function public.get_explore_recent(
  p_cursor_created_at timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 20,
  p_type public.post_type default null
)
returns setof public.posts
language sql
stable
security invoker
set search_path = ''
as $$
  select p.*
  from public.posts p
  where p.visibility = 'public'
    and p.moderation_status = 'visible'
    and (p_type is null or p.type = p_type)
    and (
      p_cursor_created_at is null
      or (p.created_at, p.id) < (p_cursor_created_at, coalesce(p_cursor_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by p.created_at desc, p.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Explorer : publications populaires sur une fenêtre glissante (données réelles).
create or replace function public.get_explore_popular(
  p_window_days integer default 7,
  p_offset integer default 0,
  p_limit integer default 20,
  p_type public.post_type default null
)
returns setof public.posts
language sql
stable
security invoker
set search_path = ''
as $$
  select p.*
  from public.posts p
  where p.visibility = 'public'
    and p.moderation_status = 'visible'
    and p.created_at >= now() - make_interval(days => least(greatest(coalesce(p_window_days, 7), 1), 90))
    and (p_type is null or p.type = p_type)
    and (p.like_count + p.comment_count) > 0
  order by (p.like_count + 2 * p.comment_count) desc, p.created_at desc, p.id desc
  offset least(greatest(coalesce(p_offset, 0), 0), 200)
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Publications enregistrées.
create or replace function public.get_saved_posts(
  p_cursor_created_at timestamptz default null,
  p_limit integer default 20
)
returns setof public.posts
language sql
stable
security invoker
set search_path = ''
as $$
  select p.*
  from public.saved_posts s
  join public.posts p on p.id = s.post_id
  where s.user_id = (select auth.uid())
    and (p_cursor_created_at is null or s.created_at < p_cursor_created_at)
  order by s.created_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Recherche plein texte dans les publications.
create or replace function public.search_posts(p_query text, p_offset integer default 0, p_limit integer default 20)
returns setof public.posts
language sql
stable
security invoker
set search_path = ''
as $$
  select p.*
  from public.posts p
  where char_length(btrim(coalesce(p_query, ''))) >= 2
    and p.moderation_status = 'visible'
    and p.search_vector @@ websearch_to_tsquery('simple', p_query)
  order by ts_rank(p.search_vector, websearch_to_tsquery('simple', p_query)) desc, p.created_at desc
  offset least(greatest(coalesce(p_offset, 0), 0), 500)
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- =============================================================================
-- RPC : profils, recherche, suggestions
-- =============================================================================
create or replace function public.search_profiles(
  p_query text,
  p_coaches_only boolean default false,
  p_offset integer default 0,
  p_limit integer default 20
)
returns setof public.profiles
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select private.escape_like(private.f_unaccent(lower(btrim(coalesce(p_query, ''))))) as term,
           lower(btrim(coalesce(p_query, ''))) as raw
  )
  select p.*
  from public.profiles p, q
  where char_length(q.raw) >= 1
    and p.id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
    and (
      p.username like '%' || q.term || '%'
      or private.f_unaccent(lower(p.display_name)) like '%' || q.term || '%'
    )
    and (not p_coaches_only or p.is_coach)
    and not private.has_blocked(p.id, (select auth.uid()))
    -- Les comptes non découvrables ne sortent que sur leur pseudo exact.
    and (
      p.username = q.raw
      or coalesce((select s.discoverable from public.user_settings s where s.user_id = p.id), true)
    )
  order by (p.username = q.raw) desc, (p.username like q.term || '%') desc, p.followers_count desc, p.id
  offset least(greatest(coalesce(p_offset, 0), 0), 500)
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Explorer : listes de profils basées sur des données réelles.
create or replace function public.get_profiles_list(
  p_kind text,
  p_offset integer default 0,
  p_limit integer default 20
)
returns setof public.profiles
language sql
stable
security definer
set search_path = ''
as $$
  select p.*
  from public.profiles p
  join public.user_settings s on s.user_id = p.id
  where s.discoverable
    and p.onboarded_at is not null
    and p.id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
    and not private.is_blocked_pair(p.id, (select auth.uid()))
    and (
      (p_kind = 'most_followed' and p.followers_count > 0)
      or p_kind = 'new_members'
      or (p_kind = 'coaches' and p.is_coach and exists (
            select 1 from public.coach_profiles c where c.user_id = p.id and c.accepting_students))
    )
  order by
    case when p_kind = 'most_followed' then p.followers_count end desc nulls last,
    case when p_kind = 'coaches' then p.followers_count end desc nulls last,
    p.created_at desc, p.id
  offset least(greatest(coalesce(p_offset, 0), 0), 500)
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- Suggestions : amis de mes abonnements, puis comptes populaires.
create or replace function public.get_follow_suggestions(p_limit integer default 10)
returns setof public.profiles
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as id),
  already as (
    select following_id as id from public.follows where follower_id = (select id from me)
    union select (select id from me)
  ),
  fof as (
    select f2.following_id as candidate, count(*) as mutual
    from public.follows f1
    join public.follows f2 on f2.follower_id = f1.following_id and f2.status = 'accepted'
    where f1.follower_id = (select id from me) and f1.status = 'accepted'
    group by f2.following_id
  )
  select p.*
  from public.profiles p
  join public.user_settings s on s.user_id = p.id
  left join fof on fof.candidate = p.id
  where (select id from me) is not null
    and s.discoverable
    and p.onboarded_at is not null
    and p.id not in (select id from already)
    and not private.is_blocked_pair(p.id, (select id from me))
  order by coalesce(fof.mutual, 0) desc, p.followers_count desc, p.created_at desc
  limit least(greatest(coalesce(p_limit, 10), 1), 30);
$$;

-- Profil complet pour l'écran profil : relation, permissions, coach.
create or replace function public.get_profile(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_profile public.profiles;
  v_settings public.user_settings;
  v_follow public.follow_status;
  v_followed_by boolean;
  v_can_content boolean;
  v_coach jsonb;
  v_coaching jsonb;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where username = lower(btrim(p_username));
  if v_profile.id is null or private.has_blocked(v_profile.id, v_me) then
    return null;
  end if;
  select * into v_settings from public.user_settings where user_id = v_profile.id;
  select status into v_follow from public.follows where follower_id = v_me and following_id = v_profile.id;
  v_followed_by := exists (
    select 1 from public.follows where follower_id = v_profile.id and following_id = v_me and status = 'accepted'
  );
  v_can_content := private.can_view_profile_content(v_profile.id);

  if v_profile.is_coach then
    select jsonb_build_object(
      'professional_name', c.professional_name, 'headline', c.headline, 'bio', c.bio,
      'specialties', to_jsonb(c.specialties), 'experience_years', c.experience_years,
      'accepting_students', c.accepting_students, 'student_count', c.student_count,
      'certifications', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', cc.id, 'name', cc.name, 'issuer', cc.issuer, 'year', cc.year,
          'verification_status', cc.verification_status
        ) order by cc.created_at)
        from public.coach_certifications cc where cc.coach_id = c.user_id
      ), '[]'::jsonb)
    ) into v_coach
    from public.coach_profiles c where c.user_id = v_profile.id;
  end if;

  select jsonb_build_object(
    'relationship_id', r.id, 'status', r.status,
    'role', case when r.coach_id = v_me then 'coach' else 'student' end,
    'initiated_by_me', r.initiated_by = v_me
  ) into v_coaching
  from public.coaching_relationships r
  where r.status in ('pending', 'active')
    and ((r.coach_id = v_me and r.student_id = v_profile.id) or (r.student_id = v_me and r.coach_id = v_profile.id))
  order by r.created_at desc
  limit 1;

  return jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'relationship', jsonb_build_object(
      'is_me', v_profile.id = v_me,
      'following', coalesce(v_follow::text, 'none'),
      'followed_by', v_followed_by,
      'blocked_by_me', private.has_blocked(v_me, v_profile.id)
    ),
    'permissions', jsonb_build_object(
      'can_view_content', v_can_content,
      'can_view_workouts', v_profile.id = v_me
        or private.can_view_audience(v_profile.id, coalesce(v_settings.workouts_visibility, 'private'))
        or private.coach_has_access(v_profile.id, 'workouts'),
      'can_view_records', private.can_view_records(v_profile.id),
      'can_compare', v_profile.id <> v_me
        and coalesce(v_settings.allow_comparisons, false)
        and private.can_view_records(v_profile.id)
        and coalesce((select allow_comparisons from public.user_settings where user_id = v_me), false)
    ),
    'coach', v_coach,
    'coaching', v_coaching
  );
end;
$$;
