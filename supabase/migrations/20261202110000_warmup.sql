-- =============================================================================
-- Échauffement séparé de la séance (retour n°19)
-- Un exercice peut être marqué « échauffement » dans une séance, une routine ou un
-- programme. Le serveur force alors toutes ses séries en type « warmup » : elles sont
-- déjà exclues du volume, des records, des statistiques, des challenges et des
-- classements. Les totaux de la séance (séries, répétitions, exercices, muscles)
-- ignorent aussi les exercices d'échauffement.
-- =============================================================================

alter table public.workout_exercises add column is_warmup boolean not null default false;
alter table public.template_exercises add column is_warmup boolean not null default false;
alter table public.program_exercises add column is_warmup boolean not null default false;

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

CREATE OR REPLACE FUNCTION private.refresh_workout_aggregates(p_workout_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
         exercise_count = (select count(*) from public.workout_exercises where workout_id = v_id and not is_warmup),
         muscle_groups = coalesce((
           select array_agg(distinct e.primary_muscle)
           from public.workout_exercises we
           join public.exercises e on e.id = we.exercise_id
           where we.workout_id = v_id and not we.is_warmup
         ), '{}')
    from (
      select count(*) as sets,
             sum(coalesce(reps, 0)) as reps,
             sum(case when set_type <> 'warmup' then coalesce(weight_kg, 0) * coalesce(reps, 0) else 0 end) as volume
      from public.workout_sets ws
      where ws.workout_id = v_id
        and not exists (select 1 from public.workout_exercises we where we.id = ws.workout_exercise_id and we.is_warmup)
    ) t
   where w.id = v_id;

end;
$function$;

CREATE OR REPLACE FUNCTION public.save_template(p_template jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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

  insert into public.template_exercises (template_id, exercise_id, position, rest_seconds, notes, sets, is_warmup)
  select v_id, (x.value ->> 'exercise_id')::uuid, (x.ord - 1)::smallint,
         (x.value ->> 'rest_seconds')::integer, nullif(btrim(x.value ->> 'notes'), ''),
         coalesce(x.value -> 'sets', '[]'::jsonb), coalesce((x.value ->> 'is_warmup')::boolean, false)
  from jsonb_array_elements(v_exercises) with ordinality as x(value, ord);

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.save_program(p_program jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
      target_weight_kg, target_rpe, rest_seconds, instructions, is_warmup
    )
    select v_day_id, (x.value ->> 'exercise_id')::uuid, (x.ord - 1)::smallint,
           coalesce((x.value ->> 'target_sets')::smallint, 3),
           (x.value ->> 'target_reps_min')::smallint, (x.value ->> 'target_reps_max')::smallint,
           (x.value ->> 'target_weight_kg')::numeric, (x.value ->> 'target_rpe')::numeric,
           (x.value ->> 'rest_seconds')::integer, nullif(btrim(x.value ->> 'instructions'), ''),
           coalesce((x.value ->> 'is_warmup')::boolean, false)
    from jsonb_array_elements(coalesce(v_day -> 'exercises', '[]'::jsonb)) with ordinality as x(value, ord);
  end loop;

  -- Un coach qui modifie le programme d'un élève le notifie.
  if v_existing.assigned_to is not null and v_existing.assigned_to <> v_user then
    perform private.notify(v_existing.assigned_to, v_user, 'program_updated', 'program', v_id,
                           jsonb_build_object('program_name', btrim(p_program ->> 'name')));
  end if;

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.assign_program(p_program_id uuid, p_student_id uuid, p_start_date date DEFAULT NULL::date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      target_weight_kg, target_rpe, rest_seconds, instructions, is_warmup
    )
    select v_new_day, exercise_id, position, target_sets, target_reps_min, target_reps_max,
           target_weight_kg, target_rpe, rest_seconds, instructions, is_warmup
    from public.program_exercises where program_day_id = v_day.id;
  end loop;

  perform private.notify(p_student_id, v_me, 'program_assigned', 'program', v_new_id,
                         jsonb_build_object('program_name', v_src.name));
  return v_new_id;
end;
$function$;
