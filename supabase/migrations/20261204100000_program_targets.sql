-- =============================================================================
-- Programmes : durée et séries détaillées (retours n°27 et 28)
--  * target_duration_seconds : exercices en durée (rameur, course, gainage…),
--    pour ne plus imposer séries × répétitions × charge.
--  * set_targets : cibles série par série, ex. 1 × 5 à 100 kg puis 3 × 8 à 85 kg.
--    [{"reps": 5, "reps_max": null, "weight_kg": 100, "duration_seconds": null}, …]
--    Validées par le serveur (mêmes bornes que les colonnes), 1 à 20 séries.
-- =============================================================================

create or replace function private.valid_set_targets(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  e jsonb;
  k text;
begin
  if p is null then
    return true;
  end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 20 then
    return false;
  end if;
  for e in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' then
      return false;
    end if;
    foreach k in array array['reps', 'reps_max', 'weight_kg', 'duration_seconds'] loop
      if e ? k and jsonb_typeof(e -> k) not in ('number', 'null') then
        return false;
      end if;
    end loop;
    if (e ->> 'reps')::numeric not between 1 and 100
       or (e ->> 'reps_max')::numeric not between 1 and 100
       or (e ->> 'reps_max')::numeric < (e ->> 'reps')::numeric
       or (e ->> 'weight_kg')::numeric not between 0 and 1500
       or (e ->> 'duration_seconds')::numeric not between 1 and 86400 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

alter table public.program_exercises
  add column target_duration_seconds integer,
  add column set_targets jsonb,
  add constraint program_exercises_duration check (target_duration_seconds is null or target_duration_seconds between 1 and 86400),
  add constraint program_exercises_set_targets check (private.valid_set_targets(set_targets)),
  add constraint program_exercises_set_targets_count check (set_targets is null or jsonb_array_length(set_targets) = target_sets);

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
      target_weight_kg, target_rpe, rest_seconds, instructions, is_warmup,
      target_duration_seconds, set_targets
    )
    select v_day_id, (x.value ->> 'exercise_id')::uuid, (x.ord - 1)::smallint,
           -- Séries détaillées : le nombre de séries est celui de la liste (retour n°28).
           coalesce(
             case when jsonb_typeof(x.value -> 'set_targets') = 'array' then jsonb_array_length(x.value -> 'set_targets')::smallint end,
             (x.value ->> 'target_sets')::smallint, 3),
           (x.value ->> 'target_reps_min')::smallint, (x.value ->> 'target_reps_max')::smallint,
           (x.value ->> 'target_weight_kg')::numeric, (x.value ->> 'target_rpe')::numeric,
           (x.value ->> 'rest_seconds')::integer, nullif(btrim(x.value ->> 'instructions'), ''),
           coalesce((x.value ->> 'is_warmup')::boolean, false),
           (x.value ->> 'target_duration_seconds')::integer,
           case when jsonb_typeof(x.value -> 'set_targets') = 'array' then x.value -> 'set_targets' end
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
      target_weight_kg, target_rpe, rest_seconds, instructions, is_warmup,
      target_duration_seconds, set_targets
    )
    select v_new_day, exercise_id, position, target_sets, target_reps_min, target_reps_max,
           target_weight_kg, target_rpe, rest_seconds, instructions, is_warmup,
           target_duration_seconds, set_targets
    from public.program_exercises where program_day_id = v_day.id;
  end loop;

  perform private.notify(p_student_id, v_me, 'program_assigned', 'program', v_new_id,
                         jsonb_build_object('program_name', v_src.name));
  return v_new_id;
end;
$function$;

revoke all on function private.valid_set_targets(jsonb) from public, anon;
grant execute on function private.valid_set_targets(jsonb) to authenticated, service_role;
