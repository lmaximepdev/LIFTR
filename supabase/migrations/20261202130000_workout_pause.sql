-- =============================================================================
-- Pause pendant la séance (retour n°24)
-- Le temps passé en pause est enregistré et exclu de la durée de la séance
-- (statistiques, résumé publié, classements). PostgreSQL 17 : la colonne générée
-- duration_seconds est recalculée sans être supprimée (privilèges conservés).
-- =============================================================================

alter table public.workouts
  add column paused_seconds integer not null default 0,
  add constraint workouts_paused_seconds
    check (paused_seconds >= 0 and paused_seconds <= extract(epoch from (ended_at - started_at)));

alter table public.workouts
  alter column duration_seconds set expression as
    (greatest(extract(epoch from (ended_at - started_at))::integer - paused_seconds, 0));

-- save_workout met à jour paused_seconds lors d'un renvoi ou d'une modification.
grant update (paused_seconds) on public.workouts to authenticated;

CREATE OR REPLACE FUNCTION public.save_workout(p_workout jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_owner uuid;
  v_started timestamptz;
  v_ended timestamptz;
  v_paused integer;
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

  -- Pauses (retour n°24) : bornées à la durée totale ; la durée enregistrée les exclut.
  v_paused := least(
    greatest(coalesce((p_workout ->> 'paused_seconds')::integer, 0), 0),
    extract(epoch from (v_ended - v_started))::integer
  );

  insert into public.workouts (
    id, user_id, title, notes, started_at, ended_at, timezone,
    template_id, program_id, program_day_id, client_created_at, paused_seconds
  ) values (
    v_id, v_user,
    coalesce(nullif(btrim(p_workout ->> 'title'), ''), 'Workout'),
    nullif(btrim(p_workout ->> 'notes'), ''),
    v_started, v_ended,
    coalesce(nullif(p_workout ->> 'timezone', ''), 'UTC'),
    (p_workout ->> 'template_id')::uuid,
    (p_workout ->> 'program_id')::uuid,
    (p_workout ->> 'program_day_id')::uuid,
    (p_workout ->> 'client_created_at')::timestamptz,
    v_paused
  )
  on conflict (id) do update set
    paused_seconds = excluded.paused_seconds,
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

  insert into public.workout_exercises (id, workout_id, user_id, exercise_id, position, notes, rest_seconds, is_warmup)
  select (x.value ->> 'id')::uuid, v_id, v_user, (x.value ->> 'exercise_id')::uuid, (x.ord - 1)::smallint,
         nullif(btrim(x.value ->> 'notes'), ''), (x.value ->> 'rest_seconds')::integer,
         coalesce((x.value ->> 'is_warmup')::boolean, false)
  from jsonb_array_elements(v_exercises) with ordinality as x(value, ord);

  insert into public.workout_sets (
    id, workout_exercise_id, workout_id, user_id, exercise_id, position,
    set_type, weight_kg, reps, duration_seconds, rpe, completed_at
  )
  select coalesce((s.value ->> 'id')::uuid, gen_random_uuid()),
         (x.value ->> 'id')::uuid, v_id, v_user, (x.value ->> 'exercise_id')::uuid, (s.ord - 1)::smallint,
         -- Exercice d'échauffement : toutes ses séries sont des séries d'échauffement, donc exclues
         -- du volume, des records, des statistiques et des challenges (retour n°19).
         case when coalesce((x.value ->> 'is_warmup')::boolean, false) then 'warmup'::public.set_type
              else coalesce(nullif(s.value ->> 'set_type', ''), 'normal')::public.set_type end,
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
$function$;
