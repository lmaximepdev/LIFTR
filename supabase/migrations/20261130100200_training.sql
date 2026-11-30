-- =============================================================================
-- LIFTR — 03. Entraînement : exercices, routines, programmes, séances,
-- séries, records personnels, mesures corporelles.
-- =============================================================================
set check_function_bodies = off;

create type public.muscle_group as enum (
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms',
  'quadriceps', 'hamstrings', 'glutes', 'calves', 'abs',
  'traps', 'lower_back', 'adductors', 'full_body', 'cardio'
);
create type public.equipment_type as enum (
  'barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell',
  'band', 'smith_machine', 'ez_bar', 'trap_bar', 'plate', 'other'
);
create type public.tracking_type as enum (
  'weight_reps', 'reps_only', 'weighted_bodyweight', 'assisted_bodyweight', 'duration'
);
create type public.set_type as enum ('normal', 'warmup', 'dropset', 'failure');
create type public.record_type as enum (
  'max_weight', 'estimated_1rm', 'max_reps', 'max_set_volume', 'max_duration'
);
create type public.program_status as enum ('draft', 'active', 'completed', 'archived');

-- -----------------------------------------------------------------------------
-- Exercices : bibliothèque système (owner_id null, slug) + exercices personnels
-- -----------------------------------------------------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  owner_id uuid references public.profiles (id) on delete cascade,
  name text not null,
  description text,
  instructions text[] not null default '{}',
  translations jsonb not null default '{}'::jsonb,
  primary_muscle public.muscle_group not null,
  secondary_muscles public.muscle_group[] not null default '{}',
  equipment public.equipment_type not null,
  tracking_type public.tracking_type not null default 'weight_reps',
  mechanics text,
  media_path text,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercises_system_xor_custom check ((owner_id is null) <> (slug is null)),
  constraint exercises_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint exercises_description_length check (description is null or char_length(description) <= 2000),
  constraint exercises_instructions_count check (cardinality(instructions) <= 20),
  constraint exercises_translations_object check (jsonb_typeof(translations) = 'object'),
  constraint exercises_mechanics check (mechanics is null or mechanics in ('compound', 'isolation'))
);
create index exercises_owner_idx on public.exercises (owner_id, created_at) where owner_id is not null;
create index exercises_primary_muscle_idx on public.exercises (primary_muscle);

create trigger exercises_set_updated_at
  before update on public.exercises
  for each row execute function private.set_updated_at();

create or replace function private.exercises_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.owner_id is not null then
    perform private.enforce_rate_limit('public.exercises'::regclass, 'owner_id', new.owner_id, 50, interval '1 hour');
  end if;
  return new;
end;
$$;

create trigger exercises_before_insert
  before insert on public.exercises
  for each row execute function private.exercises_before_insert();

-- -----------------------------------------------------------------------------
-- Routines (modèles de séance)
-- -----------------------------------------------------------------------------
create table public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  notes text,
  position integer not null default 0,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint templates_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint templates_notes_length check (notes is null or char_length(notes) <= 1000)
);
create index workout_templates_owner_idx on public.workout_templates (owner_id, position, created_at);

create trigger workout_templates_set_updated_at
  before update on public.workout_templates
  for each row execute function private.set_updated_at();

create table public.template_exercises (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workout_templates (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position smallint not null,
  rest_seconds integer,
  notes text,
  -- [{ "type": "normal", "reps": 8, "weight_kg": 60, "duration_seconds": null }]
  sets jsonb not null default '[]'::jsonb,
  constraint template_exercises_rest check (rest_seconds is null or rest_seconds between 0 and 3600),
  constraint template_exercises_notes check (notes is null or char_length(notes) <= 500),
  constraint template_exercises_sets check (jsonb_typeof(sets) = 'array' and jsonb_array_length(sets) <= 30),
  unique (template_id, position)
);
create index template_exercises_template_idx on public.template_exercises (template_id, position);

-- -----------------------------------------------------------------------------
-- Programmes (cycle hebdomadaire : 1 = lundi … 7 = dimanche ; jour absent = repos)
-- -----------------------------------------------------------------------------
create table public.training_programs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  assigned_to uuid references public.profiles (id) on delete cascade,
  source_program_id uuid references public.training_programs (id) on delete set null,
  name text not null,
  description text,
  duration_weeks smallint,
  status public.program_status not null default 'draft',
  start_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint programs_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint programs_description_length check (description is null or char_length(description) <= 2000),
  constraint programs_duration check (duration_weeks is null or duration_weeks between 1 and 52)
);
create index training_programs_owner_idx on public.training_programs (owner_id, updated_at desc);
create index training_programs_assigned_idx on public.training_programs (assigned_to, status)
  where assigned_to is not null;

create trigger training_programs_set_updated_at
  before update on public.training_programs
  for each row execute function private.set_updated_at();

create table public.program_days (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.training_programs (id) on delete cascade,
  weekday smallint not null,
  title text not null,
  notes text,
  constraint program_days_weekday check (weekday between 1 and 7),
  constraint program_days_title check (char_length(btrim(title)) between 1 and 60),
  constraint program_days_notes check (notes is null or char_length(notes) <= 1000),
  unique (program_id, weekday)
);

create table public.program_exercises (
  id uuid primary key default gen_random_uuid(),
  program_day_id uuid not null references public.program_days (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position smallint not null,
  target_sets smallint not null default 3,
  target_reps_min smallint,
  target_reps_max smallint,
  target_weight_kg numeric(7, 2),
  target_rpe numeric(3, 1),
  rest_seconds integer,
  instructions text,
  constraint program_exercises_sets check (target_sets between 1 and 20),
  constraint program_exercises_reps check (
    (target_reps_min is null or target_reps_min between 1 and 100)
    and (target_reps_max is null or target_reps_max between 1 and 100)
    and (target_reps_min is null or target_reps_max is null or target_reps_max >= target_reps_min)
  ),
  constraint program_exercises_weight check (target_weight_kg is null or target_weight_kg between 0 and 1500),
  constraint program_exercises_rpe check (target_rpe is null or target_rpe between 1 and 10),
  constraint program_exercises_rest check (rest_seconds is null or rest_seconds between 0 and 3600),
  constraint program_exercises_instructions check (instructions is null or char_length(instructions) <= 1000),
  unique (program_day_id, position)
);
create index program_exercises_day_idx on public.program_exercises (program_day_id, position);

-- -----------------------------------------------------------------------------
-- Séances, exercices de séance, séries
-- -----------------------------------------------------------------------------
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  notes text,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  timezone text not null default 'UTC',
  duration_seconds integer generated always as (extract(epoch from (ended_at - started_at))::integer) stored,
  template_id uuid references public.workout_templates (id) on delete set null,
  program_id uuid references public.training_programs (id) on delete set null,
  program_day_id uuid references public.program_days (id) on delete set null,
  total_volume_kg numeric(12, 2) not null default 0,
  total_sets integer not null default 0,
  total_reps integer not null default 0,
  exercise_count integer not null default 0,
  muscle_groups public.muscle_group[] not null default '{}',
  client_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workouts_title_length check (char_length(btrim(title)) between 1 and 100),
  constraint workouts_notes_length check (notes is null or char_length(notes) <= 2000),
  constraint workouts_time_order check (ended_at >= started_at),
  constraint workouts_max_duration check (ended_at - started_at <= interval '24 hours'),
  constraint workouts_timezone_length check (char_length(timezone) between 1 and 64)
);
create index workouts_user_started_idx on public.workouts (user_id, started_at desc, id desc);
create index workouts_muscles_idx on public.workouts using gin (muscle_groups);
create index workouts_program_idx on public.workouts (program_id) where program_id is not null;

create trigger workouts_set_updated_at
  before update on public.workouts
  for each row execute function private.set_updated_at();

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position smallint not null,
  notes text,
  rest_seconds integer,
  set_count smallint not null default 0,
  best_set jsonb,
  constraint workout_exercises_position check (position >= 0),
  constraint workout_exercises_notes check (notes is null or char_length(notes) <= 1000),
  constraint workout_exercises_rest check (rest_seconds is null or rest_seconds between 0 and 3600),
  unique (workout_id, position)
);
create index workout_exercises_user_exercise_idx on public.workout_exercises (user_id, exercise_id);
create index workout_exercises_exercise_idx on public.workout_exercises (exercise_id, workout_id);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position smallint not null,
  set_type public.set_type not null default 'normal',
  weight_kg numeric(7, 2),
  reps smallint,
  duration_seconds integer,
  rpe numeric(3, 1),
  completed_at timestamptz not null,
  constraint workout_sets_position check (position >= 0),
  constraint workout_sets_weight check (weight_kg is null or weight_kg between 0 and 1500),
  constraint workout_sets_reps check (reps is null or reps between 0 and 1000),
  constraint workout_sets_duration check (duration_seconds is null or duration_seconds between 0 and 86400),
  constraint workout_sets_rpe check (rpe is null or rpe between 1 and 10),
  unique (workout_exercise_id, position)
);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, exercise_id, completed_at desc);
create index workout_sets_workout_idx on public.workout_sets (workout_id);

-- -----------------------------------------------------------------------------
-- Records personnels (historique des records battus ; is_current = record actuel)
-- -----------------------------------------------------------------------------
create table public.personal_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  record_type public.record_type not null,
  value numeric(12, 2) not null,
  previous_value numeric(12, 2),
  weight_kg numeric(7, 2),
  reps smallint,
  duration_seconds integer,
  set_id uuid not null references public.workout_sets (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  achieved_at timestamptz not null,
  is_current boolean not null default false
);
create index personal_records_lookup_idx on public.personal_records (user_id, exercise_id, record_type, achieved_at desc);
create index personal_records_workout_idx on public.personal_records (workout_id);
create index personal_records_set_idx on public.personal_records (set_id);
create unique index personal_records_current_idx on public.personal_records (user_id, exercise_id, record_type)
  where is_current;

-- -----------------------------------------------------------------------------
-- Mesures corporelles (poids de corps, pour les comparaisons relatives)
-- -----------------------------------------------------------------------------
create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  measured_on date not null,
  bodyweight_kg numeric(5, 2) not null,
  created_at timestamptz not null default now(),
  constraint body_measurements_weight check (bodyweight_kg between 20 and 400),
  unique (user_id, measured_on)
);
create index body_measurements_user_idx on public.body_measurements (user_id, measured_on desc);

-- =============================================================================
-- Calculs
-- =============================================================================

-- 1RM ESTIMÉ (formule d'Epley). Uniquement de 1 à 12 répétitions : au-delà,
-- l'estimation n'est pas fiable. Ce n'est PAS un record réalisé.
create or replace function private.estimate_1rm(p_weight numeric, p_reps integer)
returns numeric
language sql
immutable parallel safe
set search_path = ''
as $$
  select case
    when p_weight is null or p_reps is null or p_weight <= 0 or p_reps < 1 or p_reps > 12 then null
    when p_reps = 1 then round(p_weight, 2)
    else round(p_weight * (1 + p_reps / 30.0), 2)
  end;
$$;

-- Recalcule l'historique complet des records d'un utilisateur pour des exercices.
-- Un record = valeur strictement supérieure à toutes les précédentes.
-- La première valeur (previous_value null) sert de référence.
create or replace function private.recompute_personal_records(p_user uuid, p_exercise_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or p_exercise_ids is null or cardinality(p_exercise_ids) = 0 then
    return;
  end if;

  delete from public.personal_records
   where user_id = p_user and exercise_id = any (p_exercise_ids);

  -- Meilleure valeur PAR SÉANCE, comparée au meilleur des séances antérieures :
  -- une progression à l'intérieur d'une même séance n'est pas un record.
  insert into public.personal_records (
    user_id, exercise_id, record_type, value, previous_value,
    weight_kg, reps, duration_seconds, set_id, workout_id, achieved_at
  )
  with s as (
    select ws.id, ws.workout_id, ws.exercise_id, ws.weight_kg, ws.reps, ws.duration_seconds,
           ws.completed_at, ws.position, w.started_at, e.tracking_type
    from public.workout_sets ws
    join public.workouts w on w.id = ws.workout_id
    join public.exercises e on e.id = ws.exercise_id
    where ws.user_id = p_user
      and ws.exercise_id = any (p_exercise_ids)
      and ws.set_type <> 'warmup'
  ),
  v as (
    select s.*, x.record_type, x.value
    from s
    cross join lateral (
      values
        ('max_weight'::public.record_type,
          case when s.tracking_type in ('weight_reps', 'weighted_bodyweight')
                and coalesce(s.reps, 0) >= 1 and s.weight_kg > 0 then s.weight_kg end),
        ('estimated_1rm'::public.record_type,
          case when s.tracking_type = 'weight_reps' then private.estimate_1rm(s.weight_kg, s.reps) end),
        ('max_reps'::public.record_type,
          case when s.tracking_type <> 'duration' and s.reps > 0 then s.reps::numeric end),
        ('max_set_volume'::public.record_type,
          case when s.tracking_type = 'weight_reps' and s.weight_kg > 0 and s.reps > 0
               then round(s.weight_kg * s.reps, 2) end),
        ('max_duration'::public.record_type,
          case when s.tracking_type = 'duration' and s.duration_seconds > 0 then s.duration_seconds::numeric end)
    ) as x(record_type, value)
    where x.value is not null
  ),
  per_workout as (
    select distinct on (exercise_id, record_type, workout_id)
           exercise_id, record_type, workout_id, started_at, id as set_id, value,
           weight_kg, reps, duration_seconds, completed_at
    from v
    order by exercise_id, record_type, workout_id, value desc, completed_at, position, id
  ),
  ranked as (
    select pw.*,
           max(pw.value) over (
             partition by pw.exercise_id, pw.record_type
             order by pw.started_at, pw.workout_id
             rows between unbounded preceding and 1 preceding
           ) as prev_best
    from per_workout pw
  )
  select p_user, exercise_id, record_type, value, prev_best,
         weight_kg, reps, duration_seconds, set_id, workout_id, completed_at
  from ranked
  where prev_best is null or value > prev_best;

  update public.personal_records pr
     set is_current = true
   where pr.id in (
     select distinct on (exercise_id, record_type) id
     from public.personal_records
     where user_id = p_user and exercise_id = any (p_exercise_ids)
     order by exercise_id, record_type, value desc, achieved_at asc
   );
end;
$$;

-- Suppression directe de séries / séances : maintient les records à jour.
create or replace function private.after_workout_sets_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if current_setting('liftr.bulk_workout_write', true) = 'on' then
    return null;
  end if;
  for r in
    select o.user_id, array_agg(distinct o.exercise_id) as exercise_ids
    from old_sets o
    where exists (select 1 from public.profiles p where p.id = o.user_id)
    group by o.user_id
  loop
    perform private.recompute_personal_records(r.user_id, r.exercise_ids);
  end loop;
  return null;
end;
$$;

create trigger workout_sets_after_delete
  after delete on public.workout_sets
  referencing old table as old_sets
  for each statement execute function private.after_workout_sets_deleted();

-- Compteur de séances sur le profil + progression challenges / badges.
create or replace function private.workouts_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set workouts_count = workouts_count + 1 where id = new.user_id;
    return new;
  else
    update public.profiles set workouts_count = greatest(workouts_count - 1, 0) where id = old.user_id;
    if exists (select 1 from public.profiles where id = old.user_id) then
      perform private.on_training_data_changed(old.user_id);
    end if;
    return old;
  end if;
end;
$$;

create trigger workouts_after_change
  after insert or delete on public.workouts
  for each row execute function private.workouts_after_change();

-- Point d'extension appelé après chaque modification des données d'entraînement
-- (redéfini par la migration « gamification »).
create or replace function private.on_training_data_changed(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  return;
end;
$$;

-- Totaux et résumés d'une séance (calcul serveur : non modifiables par le client).
create or replace function private.refresh_workout_aggregates(p_workout_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_workout_id;
begin
  -- Résumés par exercice (affichage dans le fil sans recharger toutes les séries)
  update public.workout_exercises we
     set set_count = agg.cnt, best_set = agg.best
    from (
      select workout_exercise_id,
             count(*)::smallint as cnt,
             (array_agg(
                jsonb_build_object('weight_kg', weight_kg, 'reps', reps, 'duration_seconds', duration_seconds)
                order by coalesce(weight_kg, 0) desc, coalesce(reps, 0) desc, coalesce(duration_seconds, 0) desc
              ) filter (where set_type <> 'warmup'))[1] as best
      from public.workout_sets
      where workout_id = v_id
      group by workout_exercise_id
    ) agg
   where we.id = agg.workout_exercise_id;

  update public.workouts w
     set total_sets = coalesce(t.sets, 0),
         total_reps = coalesce(t.reps, 0),
         total_volume_kg = coalesce(t.volume, 0),
         exercise_count = (select count(*) from public.workout_exercises where workout_id = v_id),
         muscle_groups = coalesce((
           select array_agg(distinct e.primary_muscle)
           from public.workout_exercises we
           join public.exercises e on e.id = we.exercise_id
           where we.workout_id = v_id
         ), '{}')
    from (
      select count(*) as sets,
             sum(coalesce(reps, 0)) as reps,
             sum(case when set_type <> 'warmup' then coalesce(weight_kg, 0) * coalesce(reps, 0) else 0 end) as volume
      from public.workout_sets
      where workout_id = v_id
    ) t
   where w.id = v_id;

end;
$$;

-- =============================================================================
-- RPC : enregistrement atomique et idempotent d'une séance
-- =============================================================================
-- Payload :
-- {
--   "id": uuid (généré par l'app), "title": text, "notes": text|null,
--   "started_at": iso, "ended_at": iso, "timezone": "Europe/Paris",
--   "template_id": uuid|null, "program_id": uuid|null, "program_day_id": uuid|null,
--   "client_created_at": iso|null,
--   "exercises": [{ "id": uuid, "exercise_id": uuid, "notes": text|null, "rest_seconds": int|null,
--                   "sets": [{ "id": uuid, "set_type": "normal", "weight_kg": 80, "reps": 8,
--                              "duration_seconds": null, "rpe": null, "completed_at": iso }] }]
-- }
create or replace function public.save_workout(p_workout jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_owner uuid;
  v_started timestamptz;
  v_ended timestamptz;
  v_old_exercises uuid[];
  v_new_exercises uuid[];
  v_exercises jsonb := coalesce(p_workout -> 'exercises', '[]'::jsonb);
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(p_workout) <> 'object' or jsonb_typeof(v_exercises) <> 'array' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  v_id := (p_workout ->> 'id')::uuid;
  v_started := (p_workout ->> 'started_at')::timestamptz;
  v_ended := coalesce((p_workout ->> 'ended_at')::timestamptz, now());
  if v_id is null or v_started is null then
    raise exception 'invalid_payload' using errcode = '22023', detail = 'id and started_at are required';
  end if;
  if v_started > now() + interval '1 day' then
    raise exception 'invalid_payload' using errcode = '22023', detail = 'started_at is in the future';
  end if;
  if jsonb_array_length(v_exercises) > 50 then
    raise exception 'invalid_payload' using errcode = '22023', detail = 'too many exercises';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_exercises) x
    where (x ->> 'id') is null or (x ->> 'exercise_id') is null
       or jsonb_typeof(coalesce(x -> 'sets', '[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(x -> 'sets', '[]'::jsonb)) > 50
  ) then
    raise exception 'invalid_payload' using errcode = '22023', detail = 'invalid exercise entry';
  end if;

  select user_id into v_owner from public.workouts where id = v_id;
  if v_owner is not null and v_owner <> v_user then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.workouts (
    id, user_id, title, notes, started_at, ended_at, timezone,
    template_id, program_id, program_day_id, client_created_at
  ) values (
    v_id, v_user,
    coalesce(nullif(btrim(p_workout ->> 'title'), ''), 'Workout'),
    nullif(btrim(p_workout ->> 'notes'), ''),
    v_started, v_ended,
    coalesce(nullif(p_workout ->> 'timezone', ''), 'UTC'),
    (p_workout ->> 'template_id')::uuid,
    (p_workout ->> 'program_id')::uuid,
    (p_workout ->> 'program_day_id')::uuid,
    (p_workout ->> 'client_created_at')::timestamptz
  )
  on conflict (id) do update set
    title = excluded.title,
    notes = excluded.notes,
    started_at = excluded.started_at,
    ended_at = excluded.ended_at,
    timezone = excluded.timezone,
    template_id = excluded.template_id,
    program_id = excluded.program_id,
    program_day_id = excluded.program_day_id;

  select coalesce(array_agg(distinct exercise_id), '{}') into v_old_exercises
  from public.workout_exercises where workout_id = v_id;

  -- Remplacement complet du contenu (les records sont recalculés une seule fois à la fin).
  perform set_config('liftr.bulk_workout_write', 'on', true);
  delete from public.workout_exercises where workout_id = v_id;
  perform set_config('liftr.bulk_workout_write', 'off', true);

  insert into public.workout_exercises (id, workout_id, user_id, exercise_id, position, notes, rest_seconds)
  select (x.value ->> 'id')::uuid, v_id, v_user, (x.value ->> 'exercise_id')::uuid, (x.ord - 1)::smallint,
         nullif(btrim(x.value ->> 'notes'), ''), (x.value ->> 'rest_seconds')::integer
  from jsonb_array_elements(v_exercises) with ordinality as x(value, ord);

  insert into public.workout_sets (
    id, workout_exercise_id, workout_id, user_id, exercise_id, position,
    set_type, weight_kg, reps, duration_seconds, rpe, completed_at
  )
  select coalesce((s.value ->> 'id')::uuid, gen_random_uuid()),
         (x.value ->> 'id')::uuid, v_id, v_user, (x.value ->> 'exercise_id')::uuid, (s.ord - 1)::smallint,
         coalesce(nullif(s.value ->> 'set_type', ''), 'normal')::public.set_type,
         (s.value ->> 'weight_kg')::numeric,
         (s.value ->> 'reps')::smallint,
         (s.value ->> 'duration_seconds')::integer,
         (s.value ->> 'rpe')::numeric,
         least(greatest(coalesce((s.value ->> 'completed_at')::timestamptz, v_ended), v_started), v_ended)
  from jsonb_array_elements(v_exercises) with ordinality as x(value, ord)
  cross join lateral jsonb_array_elements(coalesce(x.value -> 'sets', '[]'::jsonb)) with ordinality as s(value, ord);

  perform private.refresh_workout_aggregates(v_id);

  select coalesce(array_agg(distinct exercise_id), '{}') into v_new_exercises
  from public.workout_exercises where workout_id = v_id;

  perform private.recompute_personal_records(
    v_user, array(select distinct unnest(v_old_exercises || v_new_exercises))
  );

  if (p_workout ->> 'template_id') is not null then
    update public.workout_templates set last_used_at = now()
     where id = (p_workout ->> 'template_id')::uuid and owner_id = v_user;
  end if;

  perform private.on_workout_saved(v_user, v_id);

  return jsonb_build_object(
    'workout_id', v_id,
    'new_records', coalesce((
      select jsonb_agg(jsonb_build_object(
        'exercise_id', pr.exercise_id,
        'record_type', pr.record_type,
        'value', pr.value,
        'previous_value', pr.previous_value,
        'weight_kg', pr.weight_kg,
        'reps', pr.reps,
        'duration_seconds', pr.duration_seconds
      ) order by pr.exercise_id, pr.record_type)
      from public.personal_records pr
      where pr.workout_id = v_id and pr.previous_value is not null
    ), '[]'::jsonb)
  );
end;
$$;

-- Notifie les amis (abonnements mutuels) d'un nouveau record de charge réelle,
-- sauf si l'utilisateur garde ses records privés. Puis challenges/badges.
create or replace function private.on_workout_saved(p_user uuid, p_workout_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_records_visibility public.visibility;
  v_best record;
begin
  perform private.on_training_data_changed(p_user);

  select records_visibility into v_records_visibility from public.user_settings where user_id = p_user;
  if coalesce(v_records_visibility, 'private') = 'private' then
    return;
  end if;

  select pr.exercise_id, pr.value, e.name into v_best
  from public.personal_records pr
  join public.exercises e on e.id = pr.exercise_id
  where pr.workout_id = p_workout_id
    and pr.record_type = 'max_weight'
    and pr.previous_value is not null
  order by pr.value desc
  limit 1;

  if v_best.exercise_id is null then
    return;
  end if;

  insert into public.notifications (recipient_id, actor_id, type, entity_type, entity_id, data)
  select f1.follower_id, p_user, 'friend_record', 'workout', p_workout_id,
         jsonb_build_object('exercise_id', v_best.exercise_id, 'exercise_name', v_best.name, 'value', v_best.value)
  from public.follows f1
  join public.follows f2
    on f2.follower_id = f1.following_id and f2.following_id = f1.follower_id and f2.status = 'accepted'
  where f1.following_id = p_user and f1.status = 'accepted'
    and not private.is_blocked_pair(f1.follower_id, p_user)
  limit 500
  on conflict (recipient_id, type, actor_id, entity_id)
    where type in (
      'follow', 'follow_request', 'follow_accepted', 'like',
      'coach_request', 'coach_invite', 'coach_accepted',
      'challenge_invite', 'challenge_started', 'challenge_completed',
      'achievement_unlocked', 'friend_record', 'program_assigned'
    )
  do update set data = excluded.data;
end;
$$;

-- =============================================================================
-- RPC : routines et programmes (remplacement atomique du contenu)
-- =============================================================================
create or replace function public.save_template(p_template jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid := coalesce((p_template ->> 'id')::uuid, gen_random_uuid());
  v_owner uuid;
  v_exercises jsonb := coalesce(p_template -> 'exercises', '[]'::jsonb);
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(v_exercises) <> 'array' or jsonb_array_length(v_exercises) > 50 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  select owner_id into v_owner from public.workout_templates where id = v_id;
  if v_owner is not null and v_owner <> v_user then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.workout_templates (id, owner_id, name, notes)
  values (v_id, v_user, btrim(p_template ->> 'name'), nullif(btrim(p_template ->> 'notes'), ''))
  on conflict (id) do update set name = excluded.name, notes = excluded.notes;

  delete from public.template_exercises where template_id = v_id;

  insert into public.template_exercises (template_id, exercise_id, position, rest_seconds, notes, sets)
  select v_id, (x.value ->> 'exercise_id')::uuid, (x.ord - 1)::smallint,
         (x.value ->> 'rest_seconds')::integer, nullif(btrim(x.value ->> 'notes'), ''),
         coalesce(x.value -> 'sets', '[]'::jsonb)
  from jsonb_array_elements(v_exercises) with ordinality as x(value, ord);

  return v_id;
end;
$$;

create or replace function public.save_program(p_program jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid := coalesce((p_program ->> 'id')::uuid, gen_random_uuid());
  v_existing public.training_programs;
  v_days jsonb := coalesce(p_program -> 'days', '[]'::jsonb);
  v_day jsonb;
  v_day_id uuid;
begin
  if v_user is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if jsonb_typeof(v_days) <> 'array' or jsonb_array_length(v_days) > 7 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  select * into v_existing from public.training_programs where id = v_id;
  if v_existing.id is not null and v_existing.owner_id <> v_user then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.training_programs (id, owner_id, name, description, duration_weeks, status, start_date)
  values (
    v_id, v_user, btrim(p_program ->> 'name'), nullif(btrim(p_program ->> 'description'), ''),
    (p_program ->> 'duration_weeks')::smallint,
    coalesce((p_program ->> 'status')::public.program_status, 'draft'),
    (p_program ->> 'start_date')::date
  )
  on conflict (id) do update set
    name = excluded.name,
    description = excluded.description,
    duration_weeks = excluded.duration_weeks,
    status = coalesce((p_program ->> 'status')::public.program_status, public.training_programs.status),
    start_date = excluded.start_date;

  delete from public.program_days where program_id = v_id;

  for v_day in select value from jsonb_array_elements(v_days) loop
    insert into public.program_days (program_id, weekday, title, notes)
    values (v_id, (v_day ->> 'weekday')::smallint, btrim(v_day ->> 'title'), nullif(btrim(v_day ->> 'notes'), ''))
    returning id into v_day_id;

    insert into public.program_exercises (
      program_day_id, exercise_id, position, target_sets, target_reps_min, target_reps_max,
      target_weight_kg, target_rpe, rest_seconds, instructions
    )
    select v_day_id, (x.value ->> 'exercise_id')::uuid, (x.ord - 1)::smallint,
           coalesce((x.value ->> 'target_sets')::smallint, 3),
           (x.value ->> 'target_reps_min')::smallint, (x.value ->> 'target_reps_max')::smallint,
           (x.value ->> 'target_weight_kg')::numeric, (x.value ->> 'target_rpe')::numeric,
           (x.value ->> 'rest_seconds')::integer, nullif(btrim(x.value ->> 'instructions'), '')
    from jsonb_array_elements(coalesce(v_day -> 'exercises', '[]'::jsonb)) with ordinality as x(value, ord);
  end loop;

  -- Un coach qui modifie le programme d'un élève le notifie.
  if v_existing.assigned_to is not null and v_existing.assigned_to <> v_user then
    perform private.notify(v_existing.assigned_to, v_user, 'program_updated', 'program', v_id,
                           jsonb_build_object('program_name', btrim(p_program ->> 'name')));
  end if;

  return v_id;
end;
$$;

-- Le coach attribue un programme à un élève : copie personnalisée.
create or replace function public.assign_program(p_program_id uuid, p_student_id uuid, p_start_date date default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_src public.training_programs;
  v_new_id uuid := gen_random_uuid();
  v_day record;
  v_new_day uuid;
begin
  select * into v_src from public.training_programs where id = p_program_id;
  if v_src.id is null or v_src.owner_id <> v_me then
    raise exception 'program_not_found' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.coaching_relationships
    where coach_id = v_me and student_id = p_student_id and status = 'active'
  ) then
    raise exception 'not_your_student' using errcode = '42501';
  end if;

  insert into public.training_programs (
    id, owner_id, assigned_to, source_program_id, name, description, duration_weeks, status, start_date
  ) values (
    v_new_id, v_me, p_student_id, v_src.id, v_src.name, v_src.description, v_src.duration_weeks,
    'active', coalesce(p_start_date, current_date)
  );

  for v_day in select * from public.program_days where program_id = v_src.id order by weekday loop
    insert into public.program_days (program_id, weekday, title, notes)
    values (v_new_id, v_day.weekday, v_day.title, v_day.notes)
    returning id into v_new_day;

    insert into public.program_exercises (
      program_day_id, exercise_id, position, target_sets, target_reps_min, target_reps_max,
      target_weight_kg, target_rpe, rest_seconds, instructions
    )
    select v_new_day, exercise_id, position, target_sets, target_reps_min, target_reps_max,
           target_weight_kg, target_rpe, rest_seconds, instructions
    from public.program_exercises where program_day_id = v_day.id;
  end loop;

  perform private.notify(p_student_id, v_me, 'program_assigned', 'program', v_new_id,
                         jsonb_build_object('program_name', v_src.name));
  return v_new_id;
end;
$$;

-- L'élève (ou le propriétaire) change le statut d'un programme (actif, terminé, archivé).
create or replace function public.set_program_status(p_program_id uuid, p_status public.program_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.training_programs
     set status = p_status
   where id = p_program_id
     and (owner_id = (select auth.uid()) or assigned_to = (select auth.uid()));
  if not found then
    raise exception 'program_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- =============================================================================
-- Helpers RLS entraînement
-- =============================================================================
create or replace function private.setting_visibility(p_user uuid, p_kind text)
returns public.visibility
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case p_kind
             when 'workouts' then workouts_visibility
             when 'records' then records_visibility
             when 'body_metrics' then body_metrics_visibility
           end
    from public.user_settings where user_id = p_user
  ), 'private'::public.visibility);
$$;

create or replace function private.can_view_workout(p_owner uuid, p_workout_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    p_owner = (select auth.uid())
    or private.can_view_audience(p_owner, private.setting_visibility(p_owner, 'workouts'))
    or private.coach_has_access(p_owner, 'workouts')
    or exists (
      select 1 from public.posts p
      where p.workout_id = p_workout_id
        and p.moderation_status = 'visible'
        and private.can_view_audience(p.author_id, p.visibility)
    )
  );
$$;

create or replace function private.can_view_records(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    p_owner = (select auth.uid())
    or private.can_view_audience(p_owner, private.setting_visibility(p_owner, 'records'))
    or private.coach_has_access(p_owner, 'records')
  );
$$;

create or replace function private.can_view_body_metrics(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    p_owner = (select auth.uid())
    or private.can_view_audience(p_owner, private.setting_visibility(p_owner, 'body_metrics'))
    or private.coach_has_access(p_owner, 'body_metrics')
  );
$$;

create or replace function private.can_read_program(p_program_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.training_programs
    where id = p_program_id
      and (owner_id = (select auth.uid()) or assigned_to = (select auth.uid()))
  );
$$;

create or replace function private.can_edit_program(p_program_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.training_programs
    where id = p_program_id and owner_id = (select auth.uid())
  );
$$;

create or replace function private.owns_template(p_template_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workout_templates
    where id = p_template_id and owner_id = (select auth.uid())
  );
$$;

-- =============================================================================
-- RLS
-- =============================================================================
alter table public.exercises enable row level security;
alter table public.workout_templates enable row level security;
alter table public.template_exercises enable row level security;
alter table public.training_programs enable row level security;
alter table public.program_days enable row level security;
alter table public.program_exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;
alter table public.personal_records enable row level security;
alter table public.body_measurements enable row level security;

-- Exercices : système visibles par tous ; personnels visibles sauf blocage.
create policy exercises_select on public.exercises
  for select to authenticated
  using (
    owner_id is null
    or owner_id = (select auth.uid())
    or not private.is_blocked_pair((select auth.uid()), owner_id)
  );
create policy exercises_insert_own on public.exercises
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy exercises_update_own on public.exercises
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy exercises_delete_own on public.exercises
  for delete to authenticated using (owner_id = (select auth.uid()));

revoke insert, update on public.exercises from anon, authenticated;
grant insert (id, owner_id, name, description, instructions, primary_muscle, secondary_muscles,
              equipment, tracking_type, mechanics)
  on public.exercises to authenticated;
grant update (name, description, instructions, primary_muscle, secondary_muscles, equipment,
              tracking_type, mechanics, is_archived)
  on public.exercises to authenticated;

-- Routines : privées
create policy templates_all_own on public.workout_templates
  for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy template_exercises_all_own on public.template_exercises
  for all to authenticated
  using (private.owns_template(template_id)) with check (private.owns_template(template_id));

-- Programmes : auteur (coach ou soi-même) et élève destinataire (lecture)
create policy programs_select on public.training_programs
  for select to authenticated
  using (owner_id = (select auth.uid()) or assigned_to = (select auth.uid()));
create policy programs_insert_own on public.training_programs
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and (assigned_to is null or assigned_to = (select auth.uid())));
create policy programs_update_own on public.training_programs
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy programs_delete_own on public.training_programs
  for delete to authenticated using (owner_id = (select auth.uid()));

revoke insert, update on public.training_programs from anon, authenticated;
grant insert (id, owner_id, name, description, duration_weeks, status, start_date)
  on public.training_programs to authenticated;
grant update (name, description, duration_weeks, status, start_date)
  on public.training_programs to authenticated;

create policy program_days_select on public.program_days
  for select to authenticated using (private.can_read_program(program_id));
create policy program_days_write on public.program_days
  for all to authenticated
  using (private.can_edit_program(program_id)) with check (private.can_edit_program(program_id));

create policy program_exercises_select on public.program_exercises
  for select to authenticated
  using (exists (
    select 1 from public.program_days d
    where d.id = program_day_id and private.can_read_program(d.program_id)
  ));
create policy program_exercises_write on public.program_exercises
  for all to authenticated
  using (exists (
    select 1 from public.program_days d
    where d.id = program_day_id and private.can_edit_program(d.program_id)
  ))
  with check (exists (
    select 1 from public.program_days d
    where d.id = program_day_id and private.can_edit_program(d.program_id)
  ));

-- Séances
create policy workouts_select on public.workouts
  for select to authenticated
  using (user_id = (select auth.uid()) or private.can_view_workout(user_id, id));
create policy workouts_insert_own on public.workouts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy workouts_update_own on public.workouts
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy workouts_delete_own on public.workouts
  for delete to authenticated using (user_id = (select auth.uid()));

-- Totaux/compteurs : calculés par le serveur uniquement.
revoke update on public.workouts from anon, authenticated;
grant update (title, notes, started_at, ended_at, timezone, template_id, program_id, program_day_id)
  on public.workouts to authenticated;

create policy workout_exercises_select on public.workout_exercises
  for select to authenticated
  using (user_id = (select auth.uid()) or private.can_view_workout(user_id, workout_id));
create policy workout_exercises_insert_own on public.workout_exercises
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid()))
  );
create policy workout_exercises_delete_own on public.workout_exercises
  for delete to authenticated using (user_id = (select auth.uid()));

create policy workout_sets_select on public.workout_sets
  for select to authenticated
  using (user_id = (select auth.uid()) or private.can_view_workout(user_id, workout_id));
create policy workout_sets_insert_own on public.workout_sets
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workout_exercises we
      where we.id = workout_exercise_id and we.user_id = (select auth.uid()) and we.workout_id = workout_sets.workout_id
    )
  );
-- Les séries et exercices de séance ne sont jamais modifiés en place :
-- save_workout remplace atomiquement le contenu (résumés recalculés côté serveur).
revoke update on public.workout_exercises from anon, authenticated;
revoke update on public.workout_sets from anon, authenticated;
create policy workout_sets_delete_own on public.workout_sets
  for delete to authenticated using (user_id = (select auth.uid()));

-- Records : lecture selon le réglage de visibilité ; écriture serveur uniquement.
create policy personal_records_select on public.personal_records
  for select to authenticated
  using (user_id = (select auth.uid()) or private.can_view_records(user_id));
revoke insert, update, delete on public.personal_records from anon, authenticated;

create policy body_measurements_select on public.body_measurements
  for select to authenticated
  using (user_id = (select auth.uid()) or private.can_view_body_metrics(user_id));
create policy body_measurements_insert_own on public.body_measurements
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy body_measurements_update_own on public.body_measurements
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy body_measurements_delete_own on public.body_measurements
  for delete to authenticated using (user_id = (select auth.uid()));

-- =============================================================================
-- RPC de lecture : historique, progression, statistiques
-- =============================================================================

-- Dernières performances d'un exercice (affichées pendant la séance).
-- Retourne les séries de la dernière séance où l'exercice a été réalisé.
create or replace function public.get_last_performance(p_exercise_ids uuid[])
returns table (
  exercise_id uuid,
  workout_id uuid,
  performed_at timestamptz,
  sets jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct on (we.exercise_id)
         we.exercise_id, w.id, w.started_at,
         (
           select coalesce(jsonb_agg(jsonb_build_object(
                    'position', s.position, 'set_type', s.set_type, 'weight_kg', s.weight_kg,
                    'reps', s.reps, 'duration_seconds', s.duration_seconds, 'rpe', s.rpe
                  ) order by s.position), '[]'::jsonb)
           from public.workout_sets s where s.workout_exercise_id = we.id
         )
  from public.workout_exercises we
  join public.workouts w on w.id = we.workout_id
  where we.user_id = (select auth.uid())
    and we.exercise_id = any (p_exercise_ids)
  order by we.exercise_id, w.started_at desc;
$$;

-- Progression d'un exercice, agrégée par séance (graphiques).
create or replace function public.get_exercise_progress(
  p_exercise_id uuid, p_since timestamptz default null, p_user_id uuid default null
)
returns table (
  workout_id uuid,
  performed_at timestamptz,
  max_weight_kg numeric,
  best_e1rm_kg numeric,
  total_volume_kg numeric,
  total_reps integer,
  max_reps integer,
  max_duration_seconds integer,
  set_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.workout_id,
         min(w.started_at) as performed_at,
         max(s.weight_kg) filter (where s.set_type <> 'warmup' and coalesce(s.reps, 0) > 0),
         max(private.estimate_1rm(s.weight_kg, s.reps)) filter (where s.set_type <> 'warmup'),
         coalesce(sum(coalesce(s.weight_kg, 0) * coalesce(s.reps, 0)) filter (where s.set_type <> 'warmup'), 0),
         coalesce(sum(s.reps), 0)::integer,
         max(s.reps)::integer,
         max(s.duration_seconds)::integer,
         count(*)::integer
  from public.workout_sets s
  join public.workouts w on w.id = s.workout_id
  where s.user_id = coalesce(p_user_id, (select auth.uid()))
    and s.exercise_id = p_exercise_id
    and (p_since is null or w.started_at >= p_since)
  group by s.workout_id
  order by performed_at asc
  limit 500;
$$;

-- Statistiques d'entraînement par semaine (dans le fuseau de l'utilisateur).
create or replace function public.get_training_stats(p_weeks integer default 12, p_timezone text default 'UTC')
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_tz text := coalesce(nullif(p_timezone, ''), 'UTC');
  v_weeks integer := least(greatest(coalesce(p_weeks, 12), 1), 104);
  v_since timestamptz;
  v_result jsonb;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    v_tz := 'UTC';
  end if;
  v_since := (date_trunc('week', now() at time zone v_tz) - make_interval(weeks => v_weeks - 1)) at time zone v_tz;

  select jsonb_build_object(
    'weeks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'week_start', to_char(g.week_start, 'YYYY-MM-DD'),
               'workouts', coalesce(a.workouts, 0),
               'volume_kg', coalesce(a.volume, 0),
               'sets', coalesce(a.sets, 0),
               'duration_seconds', coalesce(a.duration, 0)
             ) order by g.week_start)
      from generate_series(
             date_trunc('week', now() at time zone v_tz) - make_interval(weeks => v_weeks - 1),
             date_trunc('week', now() at time zone v_tz),
             interval '1 week'
           ) as g(week_start)
      left join (
        select date_trunc('week', started_at at time zone v_tz) as week_start,
               count(*) as workouts, sum(total_volume_kg) as volume,
               sum(total_sets) as sets, sum(duration_seconds) as duration
        from public.workouts
        where user_id = v_user and started_at >= v_since
        group by 1
      ) a on a.week_start = g.week_start
    ), '[]'::jsonb),
    'muscles', coalesce((
      select jsonb_agg(jsonb_build_object('muscle', m.muscle, 'sets', m.sets) order by m.sets desc)
      from (
        select e.primary_muscle as muscle, count(*) as sets
        from public.workout_sets s
        join public.exercises e on e.id = s.exercise_id
        where s.user_id = v_user and s.completed_at >= now() - interval '30 days' and s.set_type <> 'warmup'
        group by e.primary_muscle
      ) m
    ), '[]'::jsonb),
    'totals', (
      select jsonb_build_object(
        'workouts', count(*),
        'volume_kg', coalesce(sum(total_volume_kg), 0),
        'sets', coalesce(sum(total_sets), 0),
        'duration_seconds', coalesce(sum(duration_seconds), 0)
      )
      from public.workouts where user_id = v_user
    )
  ) into v_result;

  return v_result;
end;
$$;
