-- =============================================================================
-- Messagerie privée entre utilisateurs (retour de test n°7).
--
-- Conversations à deux. Qui peut écrire à qui est décidé par le SERVEUR :
--   - jamais entre deux comptes dont l'un a bloqué l'autre ;
--   - toujours entre un coach et son élève (relation active) ;
--   - sinon selon le réglage du DESTINATAIRE « messages_from » :
--       'everyone'  : tout le monde ;
--       'following' : uniquement les personnes qu'il suit (par défaut, anti-spam) ;
--       'nobody'    : personne (hors coach / élève).
-- Limitation de débit, export RGPD, suppression en cascade avec le compte,
-- temps réel (Realtime) soumis à la RLS.
-- =============================================================================

alter table public.user_settings
  add column messages_from text not null default 'following',
  add constraint user_settings_messages_from check (messages_from in ('everyone', 'following', 'nobody'));

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  last_message_preview text,
  last_sender_id uuid references public.profiles (id) on delete set null,
  constraint conversations_ordered_pair check (user_a < user_b),
  constraint conversations_pair_unique unique (user_a, user_b)
);
create index conversations_user_a_idx on public.conversations (user_a, last_message_at desc);
create index conversations_user_b_idx on public.conversations (user_b, last_message_at desc);
create index conversations_last_sender_idx on public.conversations (last_sender_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_length check (char_length(btrim(body)) between 1 and 2000)
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);
create index messages_sender_idx on public.messages (sender_id, created_at desc);

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_reads_user_idx on public.conversation_reads (user_id);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_reads enable row level security;

-- -----------------------------------------------------------------------------
-- Règles (schéma privé, non exposé)
-- -----------------------------------------------------------------------------
create or replace function private.is_conversation_member(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id and (select auth.uid()) in (c.user_a, c.user_b)
  );
$$;

create or replace function private.conversation_other_member(p_conversation_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case when c.user_a = (select auth.uid()) then c.user_b else c.user_a end
  from public.conversations c
  where c.id = p_conversation_id and (select auth.uid()) in (c.user_a, c.user_b);
$$;

create or replace function private.can_message(p_sender uuid, p_recipient uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_sender is not null and p_recipient is not null and p_sender <> p_recipient
    and not private.is_blocked_pair(p_sender, p_recipient)
    and (
      exists (
        select 1 from public.coaching_relationships r
        where r.status = 'active'
          and ((r.coach_id = p_sender and r.student_id = p_recipient)
            or (r.coach_id = p_recipient and r.student_id = p_sender))
      )
      or coalesce((select s.messages_from from public.user_settings s where s.user_id = p_recipient), 'following') = 'everyone'
      or (
        coalesce((select s.messages_from from public.user_settings s where s.user_id = p_recipient), 'following') = 'following'
        and exists (
          select 1 from public.follows f
          where f.follower_id = p_recipient and f.following_id = p_sender and f.status = 'accepted'
        )
      )
    );
$$;

-- Dans une conversation existante, on peut aussi RÉPONDRE à quelqu'un qui nous a
-- écrit (sinon un abonné à sens unique ne pourrait jamais répondre). Jamais si
-- l'un des deux a bloqué l'autre.
create or replace function private.can_send_in_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_conversation_member(p_conversation_id)
    and not private.is_blocked_pair((select auth.uid()), private.conversation_other_member(p_conversation_id))
    and (
      private.can_message((select auth.uid()), private.conversation_other_member(p_conversation_id))
      or exists (
        select 1 from public.messages m
        where m.conversation_id = p_conversation_id
          and m.sender_id = private.conversation_other_member(p_conversation_id)
      )
    );
$$;

-- -----------------------------------------------------------------------------
-- Politiques RLS
-- -----------------------------------------------------------------------------
create policy conversations_select_member on public.conversations
  for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));

create policy messages_select_member on public.messages
  for select to authenticated
  using (private.is_conversation_member(conversation_id));

create policy messages_insert_allowed on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and private.can_send_in_conversation(conversation_id)
  );

create policy messages_delete_own on public.messages
  for delete to authenticated
  using (sender_id = (select auth.uid()));

create policy conversation_reads_select_own on public.conversation_reads
  for select to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Déclencheurs
-- -----------------------------------------------------------------------------
create or replace function private.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.enforce_rate_limit('public.messages', 'sender_id', new.sender_id, 30, interval '1 minute');
  perform private.enforce_rate_limit('public.messages', 'sender_id', new.sender_id, 1000, interval '1 day');
  new.body := btrim(new.body);
  new.created_at := now();
  return new;
end;
$$;

create trigger messages_before_insert
  before insert on public.messages
  for each row execute function private.messages_before_insert();

create or replace function private.refresh_conversation_summary(p_conversation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversations c
  set (last_message_at, last_message_preview, last_sender_id) = (
    select m.created_at, left(m.body, 140), m.sender_id
    from public.messages m
    where m.conversation_id = p_conversation_id
    order by m.created_at desc
    limit 1
  )
  where c.id = p_conversation_id;
$$;

create or replace function private.messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set last_message_at = new.created_at, last_message_preview = left(new.body, 140), last_sender_id = new.sender_id
  where id = new.conversation_id;
  -- L'expéditeur a forcément lu la conversation jusqu'à son propre message.
  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (new.conversation_id, new.sender_id, new.created_at)
  on conflict (conversation_id, user_id) do update
    set last_read_at = greatest(public.conversation_reads.last_read_at, excluded.last_read_at);
  return new;
end;
$$;

create trigger messages_after_insert
  after insert on public.messages
  for each row execute function private.messages_after_insert();

create or replace function private.messages_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refresh_conversation_summary(old.conversation_id);
  return old;
end;
$$;

create trigger messages_after_delete
  after delete on public.messages
  for each row execute function private.messages_after_delete();

-- -----------------------------------------------------------------------------
-- RPC
-- -----------------------------------------------------------------------------
-- Ouvre (ou crée) la conversation avec un utilisateur. Une conversation
-- existante est toujours rouverte ; l'envoi reste soumis à can_message.
create or replace function public.start_conversation(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_user_id is null or p_user_id = v_me then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  select id into v_id from public.conversations
  where user_a = least(v_me, p_user_id) and user_b = greatest(v_me, p_user_id);
  if v_id is not null then
    return v_id;
  end if;
  if not private.can_message(v_me, p_user_id) then
    raise exception 'messaging_not_allowed' using errcode = '42501';
  end if;
  insert into public.conversations (user_a, user_b)
  values (least(v_me, p_user_id), greatest(v_me, p_user_id))
  on conflict (user_a, user_b) do update set user_a = excluded.user_a
  returning id into v_id;
  return v_id;
end;
$$;

-- Le bouton « Message » d'un profil n'apparaît que si l'envoi est possible
-- (ou si une conversation existe déjà).
create or replace function public.can_message_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and not private.is_blocked_pair((select auth.uid()), p_user_id)
    and (
    private.can_message((select auth.uid()), p_user_id)
    or exists (
      select 1 from public.conversations c
      where c.user_a = least((select auth.uid()), p_user_id) and c.user_b = greatest((select auth.uid()), p_user_id)
    )
  );
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_conversation_member(p_conversation_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.conversation_reads (conversation_id, user_id, last_read_at)
  values (p_conversation_id, (select auth.uid()), now())
  on conflict (conversation_id, user_id) do update set last_read_at = now();
end;
$$;

-- -----------------------------------------------------------------------------
-- Export RGPD : ajoute conversations et messages
-- -----------------------------------------------------------------------------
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
      select jsonb_agg(jsonb_build_object('conversation_id', m.conversation_id, 'from_me', m.sender_id = v_me, 'body', m.body, 'created_at', m.created_at) order by m.created_at)
      from public.messages m join public.conversations c on c.id = m.conversation_id
      where v_me in (c.user_a, c.user_b)
    ), '[]')
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- Temps réel (la RLS s'applique aux abonnements)
-- -----------------------------------------------------------------------------
alter publication supabase_realtime add table public.messages, public.conversations;

-- -----------------------------------------------------------------------------
-- Privilèges explicites (indépendants du réglage « Data API » du projet)
-- -----------------------------------------------------------------------------
revoke all on table public.conversations, public.messages, public.conversation_reads from anon, authenticated, service_role;
grant select on table public.conversations to authenticated;
grant select, delete on table public.messages to authenticated;
grant insert (id, conversation_id, sender_id, body) on table public.messages to authenticated;
grant select on table public.conversation_reads to authenticated;
grant all on table public.conversations, public.messages, public.conversation_reads to service_role;
grant update (messages_from) on table public.user_settings to authenticated;

revoke all on function
  private.is_conversation_member(uuid), private.conversation_other_member(uuid), private.can_message(uuid, uuid), private.can_send_in_conversation(uuid),
  private.messages_before_insert(), private.refresh_conversation_summary(uuid), private.messages_after_insert(), private.messages_after_delete(),
  public.start_conversation(uuid), public.can_message_user(uuid), public.mark_conversation_read(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  private.is_conversation_member(uuid), private.conversation_other_member(uuid), private.can_message(uuid, uuid), private.can_send_in_conversation(uuid),
  public.start_conversation(uuid), public.can_message_user(uuid), public.mark_conversation_read(uuid)
  to authenticated, service_role;
