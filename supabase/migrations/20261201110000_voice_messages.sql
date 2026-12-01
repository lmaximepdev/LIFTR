-- =============================================================================
-- Messages vocaux dans la messagerie privée (retour de test n°12).
--
-- Fichier audio privé : {expéditeur}/{conversation}/{message}.m4a dans le bucket
-- « message-audio ». Seuls les deux membres de la conversation peuvent l'écouter
-- (URL signées temporaires) ; seul l'expéditeur peut le déposer, dans une
-- conversation où il a le droit d'écrire, et le supprimer. 2 minutes maximum.
-- =============================================================================

alter table public.messages
  add column kind text not null default 'text',
  add column media_path text,
  add column duration_ms integer,
  alter column body drop not null,
  drop constraint messages_body_length,
  add constraint messages_kind check (kind in ('text', 'voice')),
  add constraint messages_content check (
    (kind = 'text' and body is not null and char_length(btrim(body)) between 1 and 2000 and media_path is null and duration_ms is null)
    or (kind = 'voice' and media_path is not null and duration_ms between 500 and 120000 and (body is null or char_length(body) <= 2000))
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('message-audio', 'message-audio', false, 5242880,
   array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/ogg', 'audio/3gpp'])
on conflict (id) do update set
  public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Conversion sûre (un nom de dossier invalide ne doit jamais provoquer d'erreur).
create or replace function private.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p_value::uuid;
exception when others then
  return null;
end;
$$;

create policy "message-audio: sender uploads in allowed conversation" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'message-audio'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.can_send_in_conversation(private.try_uuid((storage.foldername(name))[2]))
  );
create policy "message-audio: conversation members can listen" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'message-audio'
    and private.is_conversation_member(private.try_uuid((storage.foldername(name))[2]))
  );
create policy "message-audio: sender can delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'message-audio' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Aperçu de conversation : « 🎤 0:12 » pour un vocal.
create or replace function private.message_preview(p_kind text, p_body text, p_duration_ms integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind = 'voice' then '🎤 ' || (p_duration_ms / 60000)::text || ':' || lpad(((p_duration_ms / 1000) % 60)::text, 2, '0')
    else left(p_body, 140)
  end;
$$;

create or replace function private.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('public.messages', 'sender_id', new.sender_id, 30, interval '1 minute');
  perform private.enforce_rate_limit('public.messages', 'sender_id', new.sender_id, 1000, interval '1 day');
  new.created_at := now();
  if new.kind = 'voice' then
    new.body := nullif(btrim(coalesce(new.body, '')), '');
    -- Le fichier doit appartenir à l'expéditeur, être rangé dans CETTE conversation et exister réellement.
    if split_part(new.media_path, '/', 1) <> new.sender_id::text
      or split_part(new.media_path, '/', 2) <> new.conversation_id::text then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'message-audio' and o.name = new.media_path) then
      raise exception 'media_not_found' using errcode = 'P0002';
    end if;
  else
    new.body := btrim(new.body);
    new.media_path := null;
    new.duration_ms := null;
  end if;
  return new;
end;
$$;

create or replace function private.messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set last_message_at = new.created_at,
      last_message_preview = private.message_preview(new.kind, new.body, new.duration_ms),
      last_sender_id = new.sender_id
  where id = new.conversation_id;
  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (new.conversation_id, new.sender_id, new.created_at)
  on conflict (conversation_id, user_id) do update
    set last_read_at = greatest(public.conversation_reads.last_read_at, excluded.last_read_at);
  return new;
end;
$$;

create or replace function private.refresh_conversation_summary(p_conversation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversations c
  set (last_message_at, last_message_preview, last_sender_id) = (
    select m.created_at, private.message_preview(m.kind, m.body, m.duration_ms), m.sender_id
    from public.messages m
    where m.conversation_id = p_conversation_id
    order by m.created_at desc
    limit 1
  )
  where c.id = p_conversation_id;
$$;

-- Export RGPD : type de message, fichier vocal (chemin) et durée.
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

-- Privilèges explicites
grant insert (id, conversation_id, sender_id, body, kind, media_path, duration_ms) on table public.messages to authenticated;
revoke all on function private.try_uuid(text), private.message_preview(text, text, integer) from public, anon, authenticated, service_role;
grant execute on function private.try_uuid(text), private.message_preview(text, text, integer) to authenticated, service_role;
