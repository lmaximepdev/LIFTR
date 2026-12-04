-- =============================================================================
-- Photos de bilan (retour n°30)
-- Données sensibles : bucket PRIVÉ, lecture uniquement par la personne et par son
-- coach actif SI elle partage ses bilans (jamais selon l'audience du profil),
-- URL signées temporaires, 4 photos maximum par bilan, images recompressées sans
-- métadonnées par l'application, export RGPD, suppression avec le compte.
-- Chemin : {propriétaire}/{bilan}/{photo}.jpg
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('checkin-photos', 'checkin-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create table public.body_measurement_photos (
  id uuid primary key default gen_random_uuid(),
  measurement_id uuid not null references public.body_measurements (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  object_path text not null unique,
  created_at timestamptz not null default now(),
  constraint body_measurement_photos_path check (
    object_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
  )
);
create index body_measurement_photos_measurement_idx on public.body_measurement_photos (measurement_id, created_at);
create index body_measurement_photos_user_idx on public.body_measurement_photos (user_id);

alter table public.body_measurement_photos enable row level security;

-- Lecture : la personne, ou son coach actif si elle partage ses bilans (pas l'audience du profil).
create or replace function private.can_view_checkin_photos(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and (p_owner = (select auth.uid()) or private.coach_has_access(p_owner, 'body_metrics'));
$$;

create policy body_measurement_photos_select on public.body_measurement_photos
  for select to authenticated using (private.can_view_checkin_photos(user_id));
create policy body_measurement_photos_insert_own on public.body_measurement_photos
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy body_measurement_photos_delete_own on public.body_measurement_photos
  for delete to authenticated using (user_id = (select auth.uid()));

-- Contrôles serveur à l'enregistrement : bilan à soi, bon dossier, fichier réellement envoyé, 4 max.
create or replace function private.body_measurement_photos_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.body_measurements m where m.id = new.measurement_id and m.user_id = new.user_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if split_part(new.object_path, '/', 1) <> new.user_id::text or split_part(new.object_path, '/', 2) <> new.measurement_id::text then
    raise exception 'invalid_media_path' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'checkin-photos' and o.name = new.object_path) then
    raise exception 'media_not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.body_measurement_photos p where p.measurement_id = new.measurement_id) >= 4 then
    raise exception 'too_many_photos' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger body_measurement_photos_before_insert
  before insert on public.body_measurement_photos
  for each row execute function private.body_measurement_photos_before_insert();

-- Nombre de fichiers déjà déposés pour un bilan. Fonction SECURITY DEFINER : une règle
-- d'accès sur storage.objects ne peut pas interroger storage.objects (récursion).
create or replace function private.checkin_photo_count(p_measurement uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from storage.objects o
   where o.bucket_id = 'checkin-photos' and (storage.foldername(o.name))[2] = p_measurement::text;
$$;

-- Stockage : dépôt dans son propre dossier, pour un bilan à soi, 4 fichiers max par bilan.
create policy "checkin-photos: owner uploads for own check-in" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'checkin-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (
      select 1 from public.body_measurements m
      where m.id = private.try_uuid((storage.foldername(name))[2]) and m.user_id = (select auth.uid())
    )
    and private.checkin_photo_count(private.try_uuid((storage.foldername(name))[2])) < 4
  );
create policy "checkin-photos: owner or sharing coach can view" on storage.objects
  for select to authenticated
  using (bucket_id = 'checkin-photos' and private.can_view_checkin_photos(private.try_uuid((storage.foldername(name))[1])));
create policy "checkin-photos: owner can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'checkin-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Export RGPD : liste des photos de bilan.
CREATE OR REPLACE FUNCTION public.export_my_data()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'format', 'liftr-export-v1',
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at,
                                          'last_sign_in_at', u.last_sign_in_at)
                from auth.users u where u.id = v_me),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_me),
    'settings', (select to_jsonb(s) from public.user_settings s where s.user_id = v_me),
    'consents', coalesce((select jsonb_agg(to_jsonb(c) order by c.accepted_at) from public.user_consents c where c.user_id = v_me), '[]'),
    'body_measurements', coalesce((select jsonb_agg(to_jsonb(b) order by b.measured_on) from public.body_measurements b where b.user_id = v_me), '[]'),
    'body_measurement_photos', coalesce((select jsonb_agg(jsonb_build_object('measurement_id', p.measurement_id, 'file', p.object_path, 'created_at', p.created_at) order by p.created_at) from public.body_measurement_photos p where p.user_id = v_me), '[]'),
    'custom_exercises', coalesce((select jsonb_agg(to_jsonb(e)) from public.exercises e where e.owner_id = v_me), '[]'),
    'workouts', coalesce((
      select jsonb_agg(to_jsonb(w) || jsonb_build_object('exercises', coalesce((
        select jsonb_agg(to_jsonb(we) || jsonb_build_object('sets', coalesce((
          select jsonb_agg(to_jsonb(s) order by s.position) from public.workout_sets s where s.workout_exercise_id = we.id
        ), '[]')) order by we.position)
        from public.workout_exercises we where we.workout_id = w.id
      ), '[]')) order by w.started_at)
      from public.workouts w where w.user_id = v_me
    ), '[]'),
    'personal_records', coalesce((select jsonb_agg(to_jsonb(r) order by r.achieved_at) from public.personal_records r where r.user_id = v_me), '[]'),
    'templates', coalesce((
      select jsonb_agg(to_jsonb(t) || jsonb_build_object('exercises', coalesce((
        select jsonb_agg(to_jsonb(te) order by te.position) from public.template_exercises te where te.template_id = t.id
      ), '[]')))
      from public.workout_templates t where t.owner_id = v_me
    ), '[]'),
    'programs', coalesce((
      select jsonb_agg(to_jsonb(pg) || jsonb_build_object('days', coalesce((
        select jsonb_agg(to_jsonb(d) || jsonb_build_object('exercises', coalesce((
          select jsonb_agg(to_jsonb(pe) order by pe.position) from public.program_exercises pe where pe.program_day_id = d.id
        ), '[]')) order by d.weekday)
        from public.program_days d where d.program_id = pg.id
      ), '[]')))
      from public.training_programs pg where pg.owner_id = v_me or pg.assigned_to = v_me
    ), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p) - 'search_vector' order by p.created_at) from public.posts p where p.author_id = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from public.comments c where c.author_id = v_me), '[]'),
    'likes', coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at) from public.likes l where l.user_id = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at) from public.saved_posts s where s.user_id = v_me), '[]'),
    'following', coalesce((select jsonb_agg(jsonb_build_object('user_id', f.following_id, 'status', f.status, 'created_at', f.created_at)) from public.follows f where f.follower_id = v_me), '[]'),
    'followers', coalesce((select jsonb_agg(jsonb_build_object('user_id', f.follower_id, 'status', f.status, 'created_at', f.created_at)) from public.follows f where f.following_id = v_me), '[]'),
    'blocks', coalesce((select jsonb_agg(to_jsonb(b)) from public.blocks b where b.blocker_id = v_me), '[]'),
    'reports', coalesce((select jsonb_agg(to_jsonb(r)) from public.reports r where r.reporter_id = v_me), '[]'),
    'coach_profile', (select to_jsonb(c) from public.coach_profiles c where c.user_id = v_me),
    'coaching_relationships', coalesce((select jsonb_agg(to_jsonb(r)) from public.coaching_relationships r where r.coach_id = v_me or r.student_id = v_me), '[]'),
    'video_submissions', coalesce((select jsonb_agg(to_jsonb(v)) from public.video_submissions v where v.student_id = v_me), '[]'),
    'video_comments', coalesce((select jsonb_agg(to_jsonb(c)) from public.video_comments c where c.author_id = v_me), '[]'),
    'media', coalesce((select jsonb_agg(to_jsonb(m)) from public.media_assets m where m.owner_id = v_me), '[]'),
    'achievements', coalesce((select jsonb_agg(to_jsonb(a)) from public.user_achievements a where a.user_id = v_me), '[]'),
    'challenges', coalesce((select jsonb_agg(to_jsonb(c)) from public.challenge_participants c where c.user_id = v_me), '[]'),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at) from public.notifications n where n.recipient_id = v_me), '[]'),
    'push_devices', coalesce((select jsonb_agg(jsonb_build_object('platform', t.platform, 'device_name', t.device_name, 'created_at', t.created_at)) from public.push_tokens t where t.user_id = v_me), '[]'),
    'conversations', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'with_user_id', case when c.user_a = v_me then c.user_b else c.user_a end, 'created_at', c.created_at) order by c.created_at)
      from public.conversations c where v_me in (c.user_a, c.user_b)
    ), '[]'),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object('conversation_id', m.conversation_id, 'from_me', m.sender_id = v_me, 'kind', m.kind, 'body', m.body, 'voice_file', m.media_path, 'duration_ms', m.duration_ms, 'created_at', m.created_at) order by m.created_at)
      from public.messages m join public.conversations c on c.id = m.conversation_id
      where v_me in (c.user_a, c.user_b)
    ), '[]')
  );
end;
$function$;

-- Privilèges explicites.
revoke all on table public.body_measurement_photos from anon, authenticated;
grant select, insert, delete on table public.body_measurement_photos to authenticated;
grant all on table public.body_measurement_photos to service_role;
revoke all on function private.can_view_checkin_photos(uuid), private.body_measurement_photos_before_insert(), private.checkin_photo_count(uuid) from public, anon;
grant execute on function private.can_view_checkin_photos(uuid), private.body_measurement_photos_before_insert(), private.checkin_photo_count(uuid) to authenticated, service_role;
