-- =============================================================================
-- LIFTR — 02. Graphe social (abonnements, blocages) et socle du coaching
-- (profils coach, certifications, relations coach/élève).
-- =============================================================================
set check_function_bodies = off;

create type public.follow_status as enum ('pending', 'accepted');
create type public.coaching_status as enum ('pending', 'active', 'declined', 'ended');
create type public.verification_status as enum ('unverified', 'pending', 'verified', 'rejected');

-- -----------------------------------------------------------------------------
-- Abonnements
-- -----------------------------------------------------------------------------
create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  status public.follow_status not null default 'accepted',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (follower_id, following_id),
  constraint follows_not_self check (follower_id <> following_id)
);
create index follows_following_idx on public.follows (following_id, status, created_at desc);
create index follows_follower_idx on public.follows (follower_id, status, created_at desc);

-- -----------------------------------------------------------------------------
-- Blocages
-- -----------------------------------------------------------------------------
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id, blocker_id);

-- -----------------------------------------------------------------------------
-- Helpers de visibilité (utilisés par toutes les politiques RLS)
-- -----------------------------------------------------------------------------
create or replace function private.is_accepted_follower(p_viewer uuid, p_target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.follows
    where follower_id = p_viewer and following_id = p_target and status = 'accepted'
  );
$$;

create or replace function private.is_private_account(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select is_private from public.profiles where id = p_user), true);
$$;

-- Le contenu « de base » d'un profil (publications publiques, abonnés…) est
-- visible si : c'est moi, ou pas de blocage et (compte public ou abonné accepté).
create or replace function private.can_view_profile_content(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then false
    when p_owner = (select auth.uid()) then true
    when private.is_blocked_pair((select auth.uid()), p_owner) then false
    when not private.is_private_account(p_owner) then true
    else private.is_accepted_follower((select auth.uid()), p_owner)
  end;
$$;

-- Visibilité d'un contenu selon son audience (public / followers / private).
-- « public » sur un compte privé = abonnés acceptés uniquement.
create or replace function private.can_view_audience(p_owner uuid, p_audience public.visibility)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then false
    when p_owner = (select auth.uid()) then true
    when p_audience = 'private' then false
    when private.is_blocked_pair((select auth.uid()), p_owner) then false
    when p_audience = 'followers' then private.is_accepted_follower((select auth.uid()), p_owner)
    else (not private.is_private_account(p_owner))
         or private.is_accepted_follower((select auth.uid()), p_owner)
  end;
$$;

-- -----------------------------------------------------------------------------
-- Triggers des abonnements : statut (public/privé), compteurs, notifications
-- -----------------------------------------------------------------------------
create or replace function private.follows_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_blocked_pair(new.follower_id, new.following_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  perform private.enforce_rate_limit('public.follows'::regclass, 'follower_id', new.follower_id, 200, interval '1 hour');
  -- Le statut ne peut pas être choisi par le client.
  if private.is_private_account(new.following_id) then
    new.status := 'pending';
    new.accepted_at := null;
  else
    new.status := 'accepted';
    new.accepted_at := now();
  end if;
  new.created_at := now();
  return new;
end;
$$;

create or replace function private.follows_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'accepted' then
      update public.profiles set followers_count = followers_count + 1 where id = new.following_id;
      update public.profiles set following_count = following_count + 1 where id = new.follower_id;
      perform private.notify(new.following_id, new.follower_id, 'follow', 'profile', new.follower_id);
    else
      perform private.notify(new.following_id, new.follower_id, 'follow_request', 'profile', new.follower_id);
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if old.status = 'pending' and new.status = 'accepted' then
      update public.profiles set followers_count = followers_count + 1 where id = new.following_id;
      update public.profiles set following_count = following_count + 1 where id = new.follower_id;
      perform private.notify(new.follower_id, new.following_id, 'follow_accepted', 'profile', new.following_id);
      -- La demande traitée disparaît du centre d'activité du destinataire.
      delete from public.notifications
       where recipient_id = new.following_id and type = 'follow_request' and actor_id = new.follower_id;
    end if;
    return new;
  else
    if old.status = 'accepted' then
      update public.profiles set followers_count = greatest(followers_count - 1, 0) where id = old.following_id;
      update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.follower_id;
    else
      delete from public.notifications
       where recipient_id = old.following_id and type = 'follow_request' and actor_id = old.follower_id;
    end if;
    return old;
  end if;
end;
$$;

create trigger follows_before_insert
  before insert on public.follows
  for each row execute function private.follows_before_insert();

create trigger follows_after_change
  after insert or update or delete on public.follows
  for each row execute function private.follows_after_change();

-- Passage d'un compte privé à public : les demandes en attente sont acceptées.
create or replace function private.profiles_after_privacy_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_private and not new.is_private then
    update public.follows
       set status = 'accepted', accepted_at = now()
     where following_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;

create trigger profiles_after_privacy_change
  after update of is_private on public.profiles
  for each row execute function private.profiles_after_privacy_change();

-- Accepter / refuser une demande d'abonnement (compte privé)
create or replace function public.respond_follow_request(p_follower_id uuid, p_accept boolean)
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
  if not exists (
    select 1 from public.follows
    where follower_id = p_follower_id and following_id = v_me and status = 'pending'
  ) then
    raise exception 'request_not_found' using errcode = 'P0002';
  end if;
  if p_accept then
    update public.follows set status = 'accepted', accepted_at = now()
     where follower_id = p_follower_id and following_id = v_me;
  else
    delete from public.follows where follower_id = p_follower_id and following_id = v_me;
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Blocage : supprime les abonnements dans les deux sens (le coaching est
-- terminé par un trigger défini dans la section coaching ci-dessous).
-- -----------------------------------------------------------------------------
create or replace function private.blocks_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and following_id = new.blocked_id)
      or (follower_id = new.blocked_id and following_id = new.blocker_id);
  update public.coaching_relationships
     set status = 'ended', ended_at = now()
   where status in ('pending', 'active')
     and ((coach_id = new.blocker_id and student_id = new.blocked_id)
       or (coach_id = new.blocked_id and student_id = new.blocker_id));
  delete from public.notifications
   where (recipient_id = new.blocker_id and actor_id = new.blocked_id)
      or (recipient_id = new.blocked_id and actor_id = new.blocker_id);
  return new;
end;
$$;

create trigger blocks_after_insert
  after insert on public.blocks
  for each row execute function private.blocks_after_insert();

-- -----------------------------------------------------------------------------
-- RLS : follows / blocks
-- -----------------------------------------------------------------------------
alter table public.follows enable row level security;
alter table public.blocks enable row level security;

-- Je vois mes propres liens ; et les listes d'abonnés/abonnements d'un profil
-- dont je peux voir le contenu (sans les comptes avec qui il y a blocage).
create policy follows_select on public.follows
  for select to authenticated
  using (
    follower_id = (select auth.uid())
    or following_id = (select auth.uid())
    or (
      status = 'accepted'
      and private.can_view_profile_content(following_id)
      and private.can_view_profile_content(follower_id)
    )
  );

create policy follows_insert_own on public.follows
  for insert to authenticated
  with check (follower_id = (select auth.uid()));

-- Se désabonner, ou retirer un abonné.
create policy follows_delete on public.follows
  for delete to authenticated
  using (follower_id = (select auth.uid()) or following_id = (select auth.uid()));

revoke update on public.follows from anon, authenticated;
revoke insert on public.follows from anon, authenticated;
grant insert (follower_id, following_id) on public.follows to authenticated;

create policy blocks_select_own on public.blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy blocks_insert_own on public.blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy blocks_delete_own on public.blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));
revoke update on public.blocks from anon, authenticated;

-- =============================================================================
-- Coaching : profils coach, certifications, relations
-- =============================================================================
create table public.coach_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  professional_name text,
  headline text,
  bio text,
  specialties text[] not null default '{}',
  experience_years smallint,
  accepting_students boolean not null default true,
  student_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coach_professional_name_length check (professional_name is null or char_length(btrim(professional_name)) between 1 and 60),
  constraint coach_headline_length check (headline is null or char_length(headline) <= 120),
  constraint coach_bio_length check (bio is null or char_length(bio) <= 2000),
  constraint coach_experience_range check (experience_years is null or experience_years between 0 and 70),
  constraint coach_specialties_allowed check (
    cardinality(specialties) <= 8 and specialties <@ array[
      'strength', 'hypertrophy', 'powerlifting', 'bodybuilding', 'weight_loss',
      'beginners', 'athletic_performance', 'mobility', 'calisthenics',
      'olympic_weightlifting', 'senior_fitness', 'women_fitness', 'injury_prevention'
    ]::text[]
  )
);
create index coach_profiles_accepting_idx on public.coach_profiles (accepting_students, student_count desc);
create index coach_profiles_specialties_idx on public.coach_profiles using gin (specialties);

create trigger coach_profiles_set_updated_at
  before update on public.coach_profiles
  for each row execute function private.set_updated_at();

create or replace function private.coach_profiles_sync_flag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set is_coach = true where id = new.user_id;
    return new;
  else
    update public.profiles set is_coach = false where id = old.user_id;
    return old;
  end if;
end;
$$;

create trigger coach_profiles_sync_flag
  after insert or delete on public.coach_profiles
  for each row execute function private.coach_profiles_sync_flag();

-- Certifications déclarées. Seule la modération peut passer le statut à
-- « verified » : l'app n'affiche « Vérifiée par LIFTR » que dans ce cas.
create table public.coach_certifications (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.coach_profiles (user_id) on delete cascade,
  name text not null,
  issuer text,
  year smallint,
  verification_status public.verification_status not null default 'unverified',
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint cert_name_length check (char_length(btrim(name)) between 2 and 120),
  constraint cert_issuer_length check (issuer is null or char_length(issuer) <= 120),
  constraint cert_year_range check (year is null or year between 1950 and 2100)
);
create index coach_certifications_coach_idx on public.coach_certifications (coach_id);

create table public.coaching_relationships (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  status public.coaching_status not null default 'pending',
  initiated_by uuid not null,
  share_workouts boolean not null default true,
  share_records boolean not null default true,
  share_body_metrics boolean not null default false,
  message text,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  ended_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint coaching_not_self check (coach_id <> student_id),
  constraint coaching_initiator check (initiated_by in (coach_id, student_id)),
  constraint coaching_message_length check (message is null or char_length(message) <= 500)
);
create unique index coaching_open_pair_idx on public.coaching_relationships (coach_id, student_id)
  where status in ('pending', 'active');
create index coaching_coach_idx on public.coaching_relationships (coach_id, status, created_at desc);
create index coaching_student_idx on public.coaching_relationships (student_id, status, created_at desc);

create trigger coaching_relationships_set_updated_at
  before update on public.coaching_relationships
  for each row execute function private.set_updated_at();

-- Le coach a-t-il accès aux données de cet élève pour ce périmètre ?
create or replace function private.coach_has_access(p_student uuid, p_scope text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.coaching_relationships r
    where r.coach_id = (select auth.uid())
      and r.student_id = p_student
      and r.status = 'active'
      and case p_scope
            when 'workouts' then r.share_workouts
            when 'records' then r.share_records
            when 'body_metrics' then r.share_body_metrics
            when 'basic' then true
            else false
          end
  );
$$;

create or replace function private.coaching_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    if new.status = 'active' then
      update public.coach_profiles set student_count = student_count + 1 where user_id = new.coach_id;
    elsif old.status = 'active' then
      update public.coach_profiles set student_count = greatest(student_count - 1, 0) where user_id = new.coach_id;
    end if;
  elsif tg_op = 'DELETE' and old.status = 'active' then
    update public.coach_profiles set student_count = greatest(student_count - 1, 0) where user_id = old.coach_id;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger coaching_after_change
  after update or delete on public.coaching_relationships
  for each row execute function private.coaching_after_change();

-- L'élève demande un suivi à un coach
create or replace function public.request_coaching(p_coach_id uuid, p_message text default null)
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
  if p_coach_id = v_me then
    raise exception 'cannot_coach_self' using errcode = 'P0001';
  end if;
  if private.is_blocked_pair(v_me, p_coach_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  if not exists (select 1 from public.coach_profiles where user_id = p_coach_id and accepting_students) then
    raise exception 'coach_not_available' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.coaching_relationships
    where coach_id = p_coach_id and student_id = v_me and status in ('pending', 'active')
  ) then
    raise exception 'relationship_exists' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('public.coaching_relationships'::regclass, 'initiated_by', v_me, 20, interval '1 day');

  insert into public.coaching_relationships (coach_id, student_id, initiated_by, message)
  values (p_coach_id, v_me, v_me, nullif(btrim(p_message), ''))
  returning id into v_id;

  perform private.notify(p_coach_id, v_me, 'coach_request', 'coaching_relationship', v_id);
  return v_id;
end;
$$;

-- Le coach invite un sportif à être suivi
create or replace function public.invite_student(p_student_id uuid, p_message text default null)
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
  if p_student_id = v_me then
    raise exception 'cannot_coach_self' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.coach_profiles where user_id = v_me) then
    raise exception 'not_a_coach' using errcode = '42501';
  end if;
  if private.is_blocked_pair(v_me, p_student_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_student_id) then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.coaching_relationships
    where coach_id = v_me and student_id = p_student_id and status in ('pending', 'active')
  ) then
    raise exception 'relationship_exists' using errcode = 'P0001';
  end if;
  perform private.enforce_rate_limit('public.coaching_relationships'::regclass, 'initiated_by', v_me, 50, interval '1 day');

  insert into public.coaching_relationships (coach_id, student_id, initiated_by, message)
  values (v_me, p_student_id, v_me, nullif(btrim(p_message), ''))
  returning id into v_id;

  perform private.notify(p_student_id, v_me, 'coach_invite', 'coaching_relationship', v_id);
  return v_id;
end;
$$;

-- Accepter / refuser : uniquement la partie qui n'a PAS initié la demande.
create or replace function public.respond_coaching_request(p_relationship_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  r public.coaching_relationships;
begin
  select * into r from public.coaching_relationships where id = p_relationship_id for update;
  if not found or v_me not in (r.coach_id, r.student_id) then
    raise exception 'relationship_not_found' using errcode = 'P0002';
  end if;
  if r.status <> 'pending' then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  if r.initiated_by = v_me then
    raise exception 'cannot_respond_own_request' using errcode = '42501';
  end if;

  update public.coaching_relationships
     set status = case when p_accept then 'active'::public.coaching_status else 'declined'::public.coaching_status end,
         responded_at = now()
   where id = p_relationship_id;

  delete from public.notifications
   where recipient_id = v_me and entity_id = p_relationship_id and type in ('coach_request', 'coach_invite');

  if p_accept then
    perform private.notify(r.initiated_by, v_me, 'coach_accepted', 'coaching_relationship', p_relationship_id);
  end if;
end;
$$;

-- Mettre fin à un suivi (coach ou élève). L'accès du coach est immédiatement retiré.
create or replace function public.end_coaching(p_relationship_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  r public.coaching_relationships;
begin
  select * into r from public.coaching_relationships where id = p_relationship_id for update;
  if not found or v_me not in (r.coach_id, r.student_id) then
    raise exception 'relationship_not_found' using errcode = 'P0002';
  end if;
  if r.status not in ('pending', 'active') then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  update public.coaching_relationships set status = 'ended', ended_at = now() where id = p_relationship_id;
  delete from public.notifications
   where entity_id = p_relationship_id and type in ('coach_request', 'coach_invite') and read_at is null;
end;
$$;

-- L'élève choisit ce que son coach peut consulter.
create or replace function public.update_coaching_sharing(
  p_relationship_id uuid, p_share_workouts boolean, p_share_records boolean, p_share_body_metrics boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.coaching_relationships
     set share_workouts = coalesce(p_share_workouts, share_workouts),
         share_records = coalesce(p_share_records, share_records),
         share_body_metrics = coalesce(p_share_body_metrics, share_body_metrics)
   where id = p_relationship_id
     and student_id = (select auth.uid())
     and status in ('pending', 'active');
  if not found then
    raise exception 'relationship_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS coaching
-- -----------------------------------------------------------------------------
alter table public.coach_profiles enable row level security;
alter table public.coach_certifications enable row level security;
alter table public.coaching_relationships enable row level security;

create policy coach_profiles_select on public.coach_profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or not private.has_blocked(user_id, (select auth.uid())));
create policy coach_profiles_insert_own on public.coach_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy coach_profiles_update_own on public.coach_profiles
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy coach_profiles_delete_own on public.coach_profiles
  for delete to authenticated using (user_id = (select auth.uid()));

revoke insert, update on public.coach_profiles from anon, authenticated;
grant insert (user_id, professional_name, headline, bio, specialties, experience_years, accepting_students)
  on public.coach_profiles to authenticated;
grant update (professional_name, headline, bio, specialties, experience_years, accepting_students)
  on public.coach_profiles to authenticated;

create policy coach_certifications_select on public.coach_certifications
  for select to authenticated
  using (coach_id = (select auth.uid()) or not private.has_blocked(coach_id, (select auth.uid())));
create policy coach_certifications_insert_own on public.coach_certifications
  for insert to authenticated with check (coach_id = (select auth.uid()));
create policy coach_certifications_update_own on public.coach_certifications
  for update to authenticated
  using (coach_id = (select auth.uid())) with check (coach_id = (select auth.uid()));
create policy coach_certifications_delete_own on public.coach_certifications
  for delete to authenticated using (coach_id = (select auth.uid()));

revoke insert, update on public.coach_certifications from anon, authenticated;
grant insert (coach_id, name, issuer, year) on public.coach_certifications to authenticated;
grant update (name, issuer, year) on public.coach_certifications to authenticated;

-- Une certification modifiée redevient « non vérifiée ».
create or replace function private.certifications_reset_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.name, new.issuer, new.year) is distinct from (old.name, old.issuer, old.year)
     and current_user = 'authenticated' then
    new.verification_status := 'unverified';
    new.verified_at := null;
  end if;
  return new;
end;
$$;

create trigger coach_certifications_reset_verification
  before update on public.coach_certifications
  for each row execute function private.certifications_reset_verification();

create policy coaching_select_participants on public.coaching_relationships
  for select to authenticated
  using (coach_id = (select auth.uid()) or student_id = (select auth.uid()));
-- Écritures uniquement via les RPC ci-dessus.
revoke insert, update, delete on public.coaching_relationships from anon, authenticated;
