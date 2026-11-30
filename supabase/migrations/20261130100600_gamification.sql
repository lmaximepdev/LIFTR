-- =============================================================================
-- LIFTR — 07. Gamification : badges, challenges, classements.
-- Principe santé : les challenges récompensent la régularité (avec repos),
-- jamais l'entraînement quotidien forcé.
-- =============================================================================
set check_function_bodies = off;

create extension if not exists pg_cron;

create type public.challenge_metric as enum (
  'workout_count', 'total_volume_kg', 'exercise_reps', 'weekly_consistency', 'exercise_e1rm_gain'
);
create type public.challenge_scope as enum ('community', 'friends', 'individual');
create type public.participant_status as enum ('invited', 'joined', 'left');

-- -----------------------------------------------------------------------------
-- Badges
-- -----------------------------------------------------------------------------
create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category text not null,
  name text not null,
  description text not null,
  translations jsonb not null default '{}'::jsonb,
  icon text not null default 'award',
  tier smallint not null default 1,
  metric text not null,
  threshold numeric not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint achievements_category check (category in ('training', 'records', 'consistency', 'social', 'challenges')),
  constraint achievements_tier check (tier between 1 and 3),
  constraint achievements_metric check (metric in (
    'workout_count', 'lifetime_volume_kg', 'pr_count', 'consistent_weeks',
    'follower_count', 'post_count', 'challenges_completed', 'challenge_reward'
  ))
);

create table public.user_achievements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);
create index user_achievements_user_idx on public.user_achievements (user_id, unlocked_at desc);

-- -----------------------------------------------------------------------------
-- Challenges
-- -----------------------------------------------------------------------------
create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  creator_id uuid references public.profiles (id) on delete cascade,
  scope public.challenge_scope not null default 'community',
  title text not null,
  description text,
  translations jsonb not null default '{}'::jsonb,
  metric public.challenge_metric not null,
  target_value numeric(12, 2) not null,
  exercise_id uuid references public.exercises (id) on delete set null,
  weekly_target smallint,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  achievement_id uuid references public.achievements (id) on delete set null,
  participant_count integer not null default 0,
  start_notified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint challenges_title_length check (char_length(btrim(title)) between 3 and 80),
  constraint challenges_description_length check (description is null or char_length(description) <= 1000),
  constraint challenges_target check (target_value > 0),
  constraint challenges_window check (ends_at > starts_at and ends_at - starts_at <= interval '366 days'),
  constraint challenges_exercise_required check (
    metric not in ('exercise_reps', 'exercise_e1rm_gain') or exercise_id is not null
  ),
  constraint challenges_weekly_target check (
    (metric = 'weekly_consistency') = (weekly_target is not null)
    and (weekly_target is null or weekly_target between 1 and 6)
  ),
  -- Les challenges communautaires sont officiels (créés par LIFTR).
  constraint challenges_scope_creator check ((scope = 'community') = (creator_id is null))
);
create index challenges_window_idx on public.challenges (scope, ends_at desc, starts_at);
create index challenges_creator_idx on public.challenges (creator_id) where creator_id is not null;

alter table public.posts
  add constraint posts_challenge_id_fkey foreign key (challenge_id)
  references public.challenges (id) on delete set null;

create table public.challenge_participants (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.participant_status not null default 'joined',
  progress numeric(12, 2) not null default 0,
  completed_at timestamptz,
  joined_at timestamptz,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);
create index challenge_participants_board_idx on public.challenge_participants
  (challenge_id, status, progress desc, completed_at);
create index challenge_participants_user_idx on public.challenge_participants (user_id, status);

create or replace function private.challenge_participants_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.challenges c
     set participant_count = (
       select count(*) from public.challenge_participants p
       where p.challenge_id = c.id and p.status = 'joined'
     )
   where c.id = coalesce(new.challenge_id, old.challenge_id);
  return coalesce(new, old);
end;
$$;

create trigger challenge_participants_count
  after insert or update of status or delete on public.challenge_participants
  for each row execute function private.challenge_participants_count();

-- -----------------------------------------------------------------------------
-- Calculs de progression
-- -----------------------------------------------------------------------------
create or replace function private.compute_challenge_progress(p_challenge_id uuid, p_user uuid)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  v numeric;
begin
  select * into c from public.challenges where id = p_challenge_id;
  if c.id is null then
    return 0;
  end if;

  if c.metric = 'workout_count' then
    select count(*) into v from public.workouts
     where user_id = p_user and started_at >= c.starts_at and started_at < c.ends_at;
  elsif c.metric = 'total_volume_kg' then
    select coalesce(sum(total_volume_kg), 0) into v from public.workouts
     where user_id = p_user and started_at >= c.starts_at and started_at < c.ends_at;
  elsif c.metric = 'exercise_reps' then
    select coalesce(sum(reps), 0) into v from public.workout_sets
     where user_id = p_user and exercise_id = c.exercise_id and set_type <> 'warmup'
       and completed_at >= c.starts_at and completed_at < c.ends_at;
  elsif c.metric = 'weekly_consistency' then
    -- Nombre de semaines (dans le fuseau de la séance) avec au moins N séances.
    select count(*) into v from (
      select date_trunc('week', started_at at time zone timezone) as wk
      from public.workouts
      where user_id = p_user and started_at >= c.starts_at and started_at < c.ends_at
      group by 1
      having count(*) >= c.weekly_target
    ) w;
  elsif c.metric = 'exercise_e1rm_gain' then
    -- Gain de 1RM ESTIMÉ pendant le challenge par rapport au meilleur avant le début.
    select greatest(
             coalesce(max(private.estimate_1rm(s.weight_kg, s.reps)) filter (where s.completed_at >= c.starts_at), 0)
             - coalesce(max(private.estimate_1rm(s.weight_kg, s.reps)) filter (where s.completed_at < c.starts_at), 0),
             0)
      into v
      from public.workout_sets s
     where s.user_id = p_user and s.exercise_id = c.exercise_id and s.set_type <> 'warmup'
       and s.completed_at < c.ends_at
       and exists (
         select 1 from public.workout_sets b
         where b.user_id = p_user and b.exercise_id = c.exercise_id and b.completed_at < c.starts_at
       );
  end if;

  return round(coalesce(v, 0), 2);
end;
$$;

create or replace function private.award_achievement(p_user uuid, p_achievement_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted uuid;
  v_name text;
begin
  insert into public.user_achievements (user_id, achievement_id)
  values (p_user, p_achievement_id)
  on conflict do nothing
  returning achievement_id into v_inserted;
  if v_inserted is not null then
    select name into v_name from public.achievements where id = p_achievement_id;
    perform private.notify(p_user, null, 'achievement_unlocked', 'achievement', p_achievement_id,
                           jsonb_build_object('name', v_name));
  end if;
end;
$$;

create or replace function private.refresh_challenge_progress(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_progress numeric;
begin
  for r in
    select p.challenge_id, p.completed_at, c.target_value, c.achievement_id, c.title, c.ends_at
    from public.challenge_participants p
    join public.challenges c on c.id = p.challenge_id
    where p.user_id = p_user
      and p.status = 'joined'
      and c.starts_at <= now()
      and c.ends_at > now() - interval '7 days' -- délai de grâce pour les séances synchronisées en retard
  loop
    v_progress := private.compute_challenge_progress(r.challenge_id, p_user);
    update public.challenge_participants
       set progress = v_progress,
           completed_at = case
             when completed_at is null and v_progress >= r.target_value then now()
             else completed_at
           end
     where challenge_id = r.challenge_id and user_id = p_user;

    if r.completed_at is null and v_progress >= r.target_value then
      perform private.notify(p_user, null, 'challenge_completed', 'challenge', r.challenge_id,
                             jsonb_build_object('title', r.title));
      if r.achievement_id is not null then
        perform private.award_achievement(p_user, r.achievement_id);
      end if;
    end if;
  end loop;
end;
$$;

-- Plus longue suite de semaines consécutives avec au moins 2 séances.
create or replace function private.longest_consistent_weeks(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  with weeks as (
    select date_trunc('week', started_at at time zone timezone)::date as wk
    from public.workouts where user_id = p_user
    group by 1 having count(*) >= 2
  ),
  grp as (
    select wk, wk - (row_number() over (order by wk) * 7)::integer as g from weeks
  )
  select coalesce(max(n), 0)::integer from (select count(*) as n from grp group by g) s;
$$;

create or replace function private.evaluate_achievements(p_user uuid, p_categories text[] default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a record;
  v_metrics jsonb;
begin
  if p_user is null or not exists (select 1 from public.profiles where id = p_user) then
    return;
  end if;

  select jsonb_build_object(
    'workout_count', p.workouts_count,
    'follower_count', p.followers_count,
    'post_count', p.posts_count,
    'lifetime_volume_kg', case when p_categories is null or 'training' = any (p_categories)
      then (select coalesce(sum(total_volume_kg), 0) from public.workouts where user_id = p_user) else 0 end,
    'pr_count', case when p_categories is null or 'records' = any (p_categories)
      then (select count(*) from public.personal_records where user_id = p_user and previous_value is not null) else 0 end,
    'consistent_weeks', case when p_categories is null or 'consistency' = any (p_categories)
      then private.longest_consistent_weeks(p_user) else 0 end,
    'challenges_completed', (
      select count(*) from public.challenge_participants where user_id = p_user and completed_at is not null
    )
  ) into v_metrics
  from public.profiles p where p.id = p_user;

  for a in
    select ach.id
    from public.achievements ach
    where ach.metric <> 'challenge_reward'
      and (p_categories is null or ach.category = any (p_categories))
      and coalesce((v_metrics ->> ach.metric)::numeric, 0) >= ach.threshold
      and not exists (
        select 1 from public.user_achievements ua where ua.user_id = p_user and ua.achievement_id = ach.id
      )
  loop
    perform private.award_achievement(p_user, a.id);
  end loop;
end;
$$;

-- Redéfinition du point d'extension appelé après chaque modification d'entraînement.
create or replace function private.on_training_data_changed(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.refresh_challenge_progress(p_user);
  perform private.evaluate_achievements(p_user, array['training', 'records', 'consistency', 'challenges']);
end;
$$;

create or replace function private.social_achievements_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'posts' then
    perform private.evaluate_achievements(new.author_id, array['social']);
  elsif tg_table_name = 'follows' and new.status = 'accepted' then
    perform private.evaluate_achievements(new.following_id, array['social']);
  end if;
  return new;
end;
$$;

create trigger posts_social_achievements
  after insert on public.posts
  for each row execute function private.social_achievements_trigger();
create trigger follows_social_achievements
  after insert or update of status on public.follows
  for each row execute function private.social_achievements_trigger();

-- -----------------------------------------------------------------------------
-- RPC challenges
-- -----------------------------------------------------------------------------
create or replace function private.can_view_challenge(p_challenge_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.challenges c
    where c.id = p_challenge_id
      and (
        c.scope = 'community'
        or c.creator_id = (select auth.uid())
        or exists (
          select 1 from public.challenge_participants p
          where p.challenge_id = c.id and p.user_id = (select auth.uid()) and p.status <> 'left'
        )
      )
  );
$$;

create or replace function public.join_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  c public.challenges;
begin
  select * into c from public.challenges where id = p_challenge_id;
  if c.id is null or not private.can_view_challenge(p_challenge_id) then
    raise exception 'challenge_not_found' using errcode = 'P0002';
  end if;
  if c.ends_at <= now() then
    raise exception 'challenge_ended' using errcode = 'P0001';
  end if;
  insert into public.challenge_participants (challenge_id, user_id, status, joined_at)
  values (p_challenge_id, v_me, 'joined', now())
  on conflict (challenge_id, user_id) do update set status = 'joined', joined_at = coalesce(public.challenge_participants.joined_at, now());
  delete from public.notifications
   where recipient_id = v_me and type = 'challenge_invite' and entity_id = p_challenge_id;
  if c.starts_at <= now() then
    perform private.refresh_challenge_progress(v_me);
  end if;
end;
$$;

create or replace function public.leave_challenge(p_challenge_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.challenge_participants set status = 'left'
   where challenge_id = p_challenge_id and user_id = (select auth.uid());
end;
$$;

-- Challenge entre amis (ou objectif personnel). Les invitations se limitent aux
-- abonnements mutuels pour éviter le spam.
create or replace function public.create_challenge(p_challenge jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid;
  v_scope public.challenge_scope := coalesce((p_challenge ->> 'scope')::public.challenge_scope, 'friends');
  v_metric public.challenge_metric := (p_challenge ->> 'metric')::public.challenge_metric;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if v_scope = 'community' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.enforce_rate_limit('public.challenges'::regclass, 'creator_id', v_me, 10, interval '1 day');

  insert into public.challenges (
    creator_id, scope, title, description, metric, target_value, exercise_id, weekly_target, starts_at, ends_at
  ) values (
    v_me, v_scope, btrim(p_challenge ->> 'title'), nullif(btrim(p_challenge ->> 'description'), ''),
    v_metric, (p_challenge ->> 'target_value')::numeric, (p_challenge ->> 'exercise_id')::uuid,
    (p_challenge ->> 'weekly_target')::smallint,
    coalesce((p_challenge ->> 'starts_at')::timestamptz, now()),
    (p_challenge ->> 'ends_at')::timestamptz
  ) returning id into v_id;

  insert into public.challenge_participants (challenge_id, user_id, status, joined_at)
  values (v_id, v_me, 'joined', now());

  if v_scope = 'friends' and jsonb_typeof(p_challenge -> 'invite_user_ids') = 'array' then
    perform public.invite_to_challenge(v_id, array(
      select (x #>> '{}')::uuid from jsonb_array_elements(p_challenge -> 'invite_user_ids') x
    ));
  end if;
  perform private.refresh_challenge_progress(v_me);
  return v_id;
end;
$$;

create or replace function public.invite_to_challenge(p_challenge_id uuid, p_user_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_title text;
  v_count integer := 0;
  v_user uuid;
begin
  select title into v_title from public.challenges
   where id = p_challenge_id and creator_id = v_me and scope = 'friends' and ends_at > now();
  if v_title is null then
    raise exception 'challenge_not_found' using errcode = 'P0002';
  end if;
  foreach v_user in array coalesce(p_user_ids[1:50], '{}') loop
    if private.is_accepted_follower(v_me, v_user) and private.is_accepted_follower(v_user, v_me)
       and not private.is_blocked_pair(v_me, v_user) then
      insert into public.challenge_participants (challenge_id, user_id, status, invited_by)
      values (p_challenge_id, v_user, 'invited', v_me)
      on conflict do nothing;
      if found then
        v_count := v_count + 1;
        perform private.notify(v_user, v_me, 'challenge_invite', 'challenge', p_challenge_id,
                               jsonb_build_object('title', v_title));
      end if;
    end if;
  end loop;
  return v_count;
end;
$$;

create or replace function public.get_challenge_leaderboard(
  p_challenge_id uuid, p_offset integer default 0, p_limit integer default 50
)
returns table (
  rank bigint, user_id uuid, username text, display_name text, avatar_path text,
  progress numeric, completed_at timestamptz, is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select rank() over (order by p.progress desc, p.completed_at asc nulls last) as rank,
           p.user_id, pr.username, pr.display_name, pr.avatar_path, p.progress, p.completed_at,
           p.user_id = (select auth.uid()) as is_me
    from public.challenge_participants p
    join public.profiles pr on pr.id = p.user_id
    where p.challenge_id = p_challenge_id
      and p.status = 'joined'
      and private.can_view_challenge(p_challenge_id)
      and (p.user_id = (select auth.uid()) or private.can_view_profile_content(p.user_id))
  ) ranked
  order by rank, username
  offset least(greatest(coalesce(p_offset, 0), 0), 1000)
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

-- Classement hebdomadaire/mensuel (données réelles uniquement, selon la confidentialité).
create or replace function public.get_leaderboard(
  p_scope text default 'following', p_metric text default 'workouts', p_days integer default 7, p_limit integer default 50
)
returns table (
  rank bigint, user_id uuid, username text, display_name text, avatar_path text, value numeric, is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with candidates as (
    select p.id
    from public.profiles p
    join public.user_settings s on s.user_id = p.id
    where (select auth.uid()) is not null
      and (
        (p_scope = 'following' and (
          p.id = (select auth.uid())
          or (private.is_accepted_follower((select auth.uid()), p.id)
              and private.can_view_audience(p.id, s.workouts_visibility))
        ))
        or (p_scope = 'global' and (
          p.id = (select auth.uid())
          or (s.workouts_visibility = 'public' and not p.is_private and s.discoverable
              and not private.is_blocked_pair(p.id, (select auth.uid())))
        ))
      )
  ),
  agg as (
    select w.user_id,
           case when p_metric = 'volume' then coalesce(sum(w.total_volume_kg), 0) else count(*)::numeric end as value
    from public.workouts w
    where w.user_id in (select id from candidates)
      and w.started_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 365))
    group by w.user_id
  )
  select rank() over (order by a.value desc) as rank,
         a.user_id, pr.username, pr.display_name, pr.avatar_path, a.value,
         a.user_id = (select auth.uid()) as is_me
  from agg a
  join public.profiles pr on pr.id = a.user_id
  where a.value > 0
  order by rank, pr.username
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

-- -----------------------------------------------------------------------------
-- Challenges officiels récurrents (créés automatiquement, données réelles)
-- -----------------------------------------------------------------------------
create or replace function private.create_official_challenges(p_reference timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month_start timestamptz := date_trunc('month', p_reference at time zone 'UTC') at time zone 'UTC';
  v_month_end timestamptz := (date_trunc('month', p_reference at time zone 'UTC') + interval '1 month') at time zone 'UTC';
  v_week_start timestamptz := date_trunc('week', p_reference at time zone 'UTC') at time zone 'UTC';
  v_week_end timestamptz := (date_trunc('week', p_reference at time zone 'UTC') + interval '1 week') at time zone 'UTC';
  v_month_key text := to_char(p_reference at time zone 'UTC', 'YYYY-MM');
  v_week_key text := to_char(p_reference at time zone 'UTC', 'IYYY-"W"IW');
  v_pullup uuid := (select id from public.exercises where slug = 'pull_up');
  v_bench uuid := (select id from public.exercises where slug = 'barbell_bench_press');
  v_badge_monthly uuid := (select id from public.achievements where slug = 'challenge_monthly_12');
  v_badge_consistency uuid := (select id from public.achievements where slug = 'challenge_consistency');
begin
  insert into public.challenges (slug, scope, title, description, translations, metric, target_value, starts_at, ends_at, achievement_id)
  values (
    'monthly-12-workouts-' || v_month_key, 'community',
    '12 workouts this month', 'Complete 12 workouts before the end of the month. Rest days count too: listen to your body.',
    jsonb_build_object('fr', jsonb_build_object(
      'title', '12 séances ce mois-ci',
      'description', 'Réalise 12 séances avant la fin du mois. Les jours de repos font partie du progrès : écoute ton corps.')),
    'workout_count', 12, v_month_start, v_month_end, v_badge_monthly
  ) on conflict (slug) do nothing;

  insert into public.challenges (slug, scope, title, description, translations, metric, target_value, weekly_target, starts_at, ends_at, achievement_id)
  values (
    'monthly-consistency-' || v_month_key, 'community',
    'Consistency: 3 sessions a week', 'Train at least 3 times a week, 4 weeks this month. Recovery days are part of the plan.',
    jsonb_build_object('fr', jsonb_build_object(
      'title', 'Régularité : 3 séances par semaine',
      'description', 'Entraîne-toi au moins 3 fois par semaine, 4 semaines ce mois-ci. La récupération fait partie du plan.')),
    'weekly_consistency', 4, 3, v_month_start, v_month_end, v_badge_consistency
  ) on conflict (slug) do nothing;

  insert into public.challenges (slug, scope, title, description, translations, metric, target_value, starts_at, ends_at)
  values (
    'monthly-volume-20t-' || v_month_key, 'community',
    '20 tonnes this month', 'Lift a cumulative 20,000 kg this month (warm-up sets excluded).',
    jsonb_build_object('fr', jsonb_build_object(
      'title', '20 tonnes ce mois-ci',
      'description', 'Soulève 20 000 kg cumulés ce mois-ci (séries d''échauffement exclues).')),
    'total_volume_kg', 20000, v_month_start, v_month_end
  ) on conflict (slug) do nothing;

  if v_pullup is not null then
    insert into public.challenges (slug, scope, title, description, translations, metric, target_value, exercise_id, starts_at, ends_at)
    values (
      'weekly-100-pullups-' || v_week_key, 'community',
      '100 pull-ups this week', 'Accumulate 100 pull-ups over the week, spread across several sessions. Stop if you feel pain.',
      jsonb_build_object('fr', jsonb_build_object(
        'title', '100 tractions cette semaine',
        'description', 'Cumule 100 tractions sur la semaine, réparties sur plusieurs séances. Arrête-toi en cas de douleur.')),
      'exercise_reps', 100, v_pullup, v_week_start, v_week_end
    ) on conflict (slug) do nothing;
  end if;

  if v_bench is not null then
    insert into public.challenges (slug, scope, title, description, translations, metric, target_value, exercise_id, starts_at, ends_at)
    values (
      'monthly-bench-progress-' || v_month_key, 'community',
      'Improve your bench press', 'Increase your estimated bench press 1RM by 2.5 kg this month. Estimate based on your sets of 1 to 12 reps.',
      jsonb_build_object('fr', jsonb_build_object(
        'title', 'Améliore ton développé couché',
        'description', 'Augmente ton 1RM estimé au développé couché de 2,5 kg ce mois-ci. Estimation calculée sur tes séries de 1 à 12 répétitions.')),
      'exercise_e1rm_gain', 2.5, v_bench, v_month_start, v_month_end
    ) on conflict (slug) do nothing;
  end if;
end;
$$;

-- Crée les challenges de la période en cours ET de la suivante (on peut les
-- rejoindre avant leur début). Idempotent (slugs uniques). Exécuté chaque jour.
create or replace function private.ensure_official_challenges()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.create_official_challenges(now());
  perform private.create_official_challenges(now() + interval '7 days');
  if extract(day from (date_trunc('month', now()) + interval '1 month' - now())) <= 7 then
    perform private.create_official_challenges(date_trunc('month', now()) + interval '1 month');
  end if;
end;
$$;

-- Notifie les participants au démarrage d'un challenge (exécuté par pg_cron).
create or replace function private.notify_challenge_starts()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
begin
  for c in
    select id, title from public.challenges
    where start_notified_at is null and starts_at <= now() and ends_at > now()
    for update skip locked
  loop
    insert into public.notifications (recipient_id, type, entity_type, entity_id, data)
    select p.user_id, 'challenge_started', 'challenge', c.id, jsonb_build_object('title', c.title)
    from public.challenge_participants p
    where p.challenge_id = c.id and p.status = 'joined'
    on conflict do nothing;
    update public.challenges set start_notified_at = now() where id = c.id;
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_participants enable row level security;

create policy achievements_select on public.achievements for select to authenticated using (true);
revoke insert, update, delete on public.achievements from anon, authenticated;

create policy user_achievements_select on public.user_achievements
  for select to authenticated
  using (user_id = (select auth.uid()) or private.can_view_profile_content(user_id));
revoke insert, update, delete on public.user_achievements from anon, authenticated;

create policy challenges_select on public.challenges
  for select to authenticated using (private.can_view_challenge(id));
create policy challenges_delete_own on public.challenges
  for delete to authenticated using (creator_id = (select auth.uid()));
revoke insert, update on public.challenges from anon, authenticated;

create policy challenge_participants_select on public.challenge_participants
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (private.can_view_challenge(challenge_id) and private.can_view_profile_content(user_id))
  );
revoke insert, update, delete on public.challenge_participants from anon, authenticated;
