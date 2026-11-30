-- =============================================================================
-- LIFTR — 05. Coaching vidéo : soumissions privées, commentaires horodatés.
-- Seuls l'élève et SON coach (relation active) accèdent à la vidéo.
-- =============================================================================
set check_function_bodies = off;

create type public.submission_status as enum ('pending_review', 'reviewed', 'needs_resubmission', 'approved');

create table public.video_submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles (id) on delete cascade,
  coach_id uuid not null references public.profiles (id) on delete cascade,
  relationship_id uuid not null references public.coaching_relationships (id) on delete cascade,
  media_id uuid not null references public.media_assets (id) on delete restrict,
  exercise_id uuid references public.exercises (id) on delete set null,
  workout_id uuid references public.workouts (id) on delete set null,
  title text not null,
  student_note text,
  status public.submission_status not null default 'pending_review',
  coach_summary text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint submissions_title_length check (char_length(btrim(title)) between 1 and 100),
  constraint submissions_note_length check (student_note is null or char_length(student_note) <= 1000),
  constraint submissions_summary_length check (coach_summary is null or char_length(coach_summary) <= 2000),
  unique (media_id)
);
create index video_submissions_student_idx on public.video_submissions (student_id, created_at desc);
create index video_submissions_coach_idx on public.video_submissions (coach_id, status, created_at desc);

create trigger video_submissions_set_updated_at
  before update on public.video_submissions
  for each row execute function private.set_updated_at();

create table public.video_comments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.video_submissions (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  -- Position dans la vidéo (ms). null = commentaire général.
  timestamp_ms integer,
  body text not null,
  -- Réservé aux annotations visuelles futures (flèches, cercles, dessins).
  annotation jsonb,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint video_comments_timestamp check (timestamp_ms is null or timestamp_ms between 0 and 3600000),
  constraint video_comments_body check (char_length(btrim(body)) between 1 and 2000),
  constraint video_comments_annotation check (annotation is null or jsonb_typeof(annotation) = 'object')
);
create index video_comments_submission_idx on public.video_comments (submission_id, timestamp_ms nulls last, created_at);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function private.is_submission_participant(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.video_submissions s
    join public.coaching_relationships r on r.id = s.relationship_id
    where s.id = p_submission_id
      and (
        s.student_id = (select auth.uid())
        or (s.coach_id = (select auth.uid()) and r.status = 'active')
      )
  );
$$;

-- Le coach peut lire un fichier vidéo uniquement s'il est rattaché à une
-- soumission qui lui est adressée ET que la relation est toujours active.
create or replace function private.coach_can_view_video_object(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.media_assets m
    join public.video_submissions s on s.media_id = m.id
    join public.coaching_relationships r on r.id = s.relationship_id
    where m.bucket = 'coach-videos'
      and (m.object_path = p_object_name or m.thumbnail_path = p_object_name)
      and s.coach_id = (select auth.uid())
      and r.status = 'active'
  );
$$;

-- -----------------------------------------------------------------------------
-- RPC
-- -----------------------------------------------------------------------------

-- L'élève envoie une vidéo (déjà uploadée et enregistrée via register_media).
create or replace function public.create_video_submission(
  p_relationship_id uuid,
  p_media_id uuid,
  p_title text,
  p_note text default null,
  p_exercise_id uuid default null,
  p_workout_id uuid default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_rel public.coaching_relationships;
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if exists (select 1 from public.video_submissions where id = v_id and student_id = v_me) then
    return v_id; -- idempotent
  end if;

  select * into v_rel from public.coaching_relationships where id = p_relationship_id;
  if v_rel.id is null or v_rel.student_id <> v_me or v_rel.status <> 'active' then
    raise exception 'no_active_coach' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.media_assets
    where id = p_media_id and owner_id = v_me and bucket = 'coach-videos' and kind = 'video'
  ) then
    raise exception 'media_not_found' using errcode = 'P0002';
  end if;
  if p_workout_id is not null and not exists (
    select 1 from public.workouts where id = p_workout_id and user_id = v_me
  ) then
    raise exception 'workout_not_owned' using errcode = '42501';
  end if;
  perform private.enforce_rate_limit('public.video_submissions'::regclass, 'student_id', v_me, 20, interval '1 day');

  insert into public.video_submissions (
    id, student_id, coach_id, relationship_id, media_id, exercise_id, workout_id, title, student_note
  ) values (
    v_id, v_me, v_rel.coach_id, v_rel.id, p_media_id, p_exercise_id, p_workout_id,
    btrim(p_title), nullif(btrim(p_note), '')
  );

  perform private.notify(v_rel.coach_id, v_me, 'video_submitted', 'video_submission', v_id,
                         jsonb_build_object('title', btrim(p_title)));
  return v_id;
end;
$$;

-- Le coach rend son verdict (revue terminée, nouvelle vidéo demandée, validé).
create or replace function public.review_video_submission(
  p_submission_id uuid,
  p_status public.submission_status,
  p_summary text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_sub public.video_submissions;
begin
  select s.* into v_sub
  from public.video_submissions s
  join public.coaching_relationships r on r.id = s.relationship_id
  where s.id = p_submission_id and s.coach_id = v_me and r.status = 'active';
  if v_sub.id is null then
    raise exception 'submission_not_found' using errcode = 'P0002';
  end if;
  if p_status = 'pending_review' then
    raise exception 'invalid_state' using errcode = '22023';
  end if;

  update public.video_submissions
     set status = p_status,
         coach_summary = coalesce(nullif(btrim(p_summary), ''), coach_summary),
         reviewed_at = now()
   where id = p_submission_id;

  perform private.notify(v_sub.student_id, v_me, 'video_reviewed', 'video_submission', p_submission_id,
                         jsonb_build_object('status', p_status, 'title', v_sub.title));
end;
$$;

-- Supprime une soumission (élève). Retourne les références de fichiers à
-- supprimer du stockage par l'application (abstraction MediaStorageService).
create or replace function public.delete_video_submission(p_submission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_sub public.video_submissions;
  v_media public.media_assets;
begin
  select * into v_sub from public.video_submissions where id = p_submission_id and student_id = v_me;
  if v_sub.id is null then
    raise exception 'submission_not_found' using errcode = 'P0002';
  end if;
  select * into v_media from public.media_assets where id = v_sub.media_id;

  delete from public.video_submissions where id = p_submission_id;
  delete from public.media_assets where id = v_sub.media_id;
  delete from public.notifications where entity_type = 'video_submission' and entity_id = p_submission_id;

  return jsonb_build_object(
    'provider', v_media.provider,
    'bucket', v_media.bucket,
    'paths', to_jsonb(array_remove(array[v_media.object_path, v_media.thumbnail_path], null))
  );
end;
$$;

-- Notification à l'autre participant quand un commentaire est ajouté.
create or replace function private.video_comments_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.video_submissions;
begin
  select * into v_sub from public.video_submissions where id = new.submission_id;
  if new.author_id = v_sub.coach_id then
    perform private.notify(v_sub.student_id, new.author_id, 'video_feedback', 'video_submission', v_sub.id,
                           jsonb_build_object('title', v_sub.title, 'timestamp_ms', new.timestamp_ms,
                                              'preview', left(new.body, 140)));
  end if;
  return new;
end;
$$;

create or replace function private.video_comments_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.enforce_rate_limit('public.video_comments'::regclass, 'author_id', new.author_id, 60, interval '10 minutes');
    new.created_at := now();
  elsif new.body is distinct from old.body or new.timestamp_ms is distinct from old.timestamp_ms then
    new.edited_at := now();
  end if;
  new.body := btrim(new.body);
  return new;
end;
$$;

create trigger video_comments_before_write
  before insert or update on public.video_comments
  for each row execute function private.video_comments_before_write();

create trigger video_comments_after_insert
  after insert on public.video_comments
  for each row execute function private.video_comments_after_insert();

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.video_submissions enable row level security;
alter table public.video_comments enable row level security;

create policy video_submissions_select on public.video_submissions
  for select to authenticated using (private.is_submission_participant(id));
-- L'élève peut corriger le titre / la note de sa soumission.
create policy video_submissions_update_student on public.video_submissions
  for update to authenticated
  using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));
revoke insert, update, delete on public.video_submissions from anon, authenticated;
grant update (title, student_note) on public.video_submissions to authenticated;

create policy video_comments_select on public.video_comments
  for select to authenticated using (private.is_submission_participant(submission_id));
create policy video_comments_insert on public.video_comments
  for insert to authenticated
  with check (author_id = (select auth.uid()) and private.is_submission_participant(submission_id));
create policy video_comments_update_own on public.video_comments
  for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy video_comments_delete_own on public.video_comments
  for delete to authenticated using (author_id = (select auth.uid()));
revoke insert, update on public.video_comments from anon, authenticated;
grant insert (id, submission_id, author_id, timestamp_ms, body) on public.video_comments to authenticated;
grant update (body, timestamp_ms) on public.video_comments to authenticated;

-- Le coach voit les métadonnées du média de ses soumissions actives.
create policy media_assets_select_coach on public.media_assets
  for select to authenticated
  using (exists (
    select 1
    from public.video_submissions s
    join public.coaching_relationships r on r.id = s.relationship_id
    where s.media_id = media_assets.id and s.coach_id = (select auth.uid()) and r.status = 'active'
  ));

-- Stockage : bucket privé coach-videos
create policy "coach-videos: student can upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'coach-videos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "coach-videos: student can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'coach-videos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "coach-videos: student or active coach can read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'coach-videos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or private.coach_can_view_video_object(name)
    )
  );
