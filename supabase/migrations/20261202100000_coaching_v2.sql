-- =============================================================================
-- Coaching v2 (retours n°14, 15, 16, 17)
--  * Arrêter d'être coach : supprimer son profil coach met fin à ses suivis
--    (l'accès aux données des élèves est retiré immédiatement).
--  * Relations libres : le profil expose les deux sens (je coache / on me coache),
--    déjà autorisés par le schéma (paire unique par sens).
--  * Programmes créés directement pour un élève, sans modèle dans « Mes programmes ».
--  * Bilans : mensurations complètes (poids, tours, masse grasse, note) pour les
--    courbes d'évolution partagées avec le coach (si l'élève partage ses mesures).
-- =============================================================================

-- 1. Fin des suivis quand un profil coach disparaît ----------------------------
create or replace function private.coach_profiles_end_relationships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Suppression du compte entier : les relations disparaissent déjà en cascade.
  if not exists (select 1 from public.profiles where id = old.user_id) then
    return old;
  end if;
  delete from public.notifications
   where type in ('coach_request', 'coach_invite') and read_at is null
     and entity_id in (
       select id from public.coaching_relationships where coach_id = old.user_id and status = 'pending'
     );
  update public.coaching_relationships
     set status = 'ended', ended_at = now()
   where coach_id = old.user_id and status in ('pending', 'active');
  return old;
end;
$$;

create trigger coach_profiles_end_relationships
  after delete on public.coach_profiles
  for each row execute function private.coach_profiles_end_relationships();

create or replace function public.delete_coach_profile()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  delete from public.coach_profiles where user_id = (select auth.uid());
  if not found then
    raise exception 'not_a_coach' using errcode = 'P0002';
  end if;
end;
$$;

-- 2. Profil : les deux sens de coaching ----------------------------------------
CREATE OR REPLACE FUNCTION public.get_profile(p_username text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_profile public.profiles;
  v_settings public.user_settings;
  v_follow public.follow_status;
  v_followed_by boolean;
  v_can_content boolean;
  v_coach jsonb;
  v_coaching jsonb;
  v_as_coach jsonb;
  v_as_student jsonb;
begin
  if v_me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where username = lower(btrim(p_username));
  if v_profile.id is null or private.has_blocked(v_profile.id, v_me) then
    return null;
  end if;
  select * into v_settings from public.user_settings where user_id = v_profile.id;
  select status into v_follow from public.follows where follower_id = v_me and following_id = v_profile.id;
  v_followed_by := exists (
    select 1 from public.follows where follower_id = v_profile.id and following_id = v_me and status = 'accepted'
  );
  v_can_content := private.can_view_profile_content(v_profile.id);

  if v_profile.is_coach then
    select jsonb_build_object(
      'professional_name', c.professional_name, 'headline', c.headline, 'bio', c.bio,
      'specialties', to_jsonb(c.specialties), 'experience_years', c.experience_years,
      'accepting_students', c.accepting_students, 'student_count', c.student_count,
      'certifications', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', cc.id, 'name', cc.name, 'issuer', cc.issuer, 'year', cc.year,
          'verification_status', cc.verification_status
        ) order by cc.created_at)
        from public.coach_certifications cc where cc.coach_id = c.user_id
      ), '[]'::jsonb)
    ) into v_coach
    from public.coach_profiles c where c.user_id = v_profile.id;
  end if;

  select jsonb_build_object(
    'relationship_id', r.id, 'status', r.status,
    'role', case when r.coach_id = v_me then 'coach' else 'student' end,
    'initiated_by_me', r.initiated_by = v_me
  ) into v_coaching
  from public.coaching_relationships r
  where r.status in ('pending', 'active')
    and ((r.coach_id = v_me and r.student_id = v_profile.id) or (r.student_id = v_me and r.coach_id = v_profile.id))
  order by r.created_at desc
  limit 1;

  -- Les deux sens possibles, indépendants (retour n°15) : je coache cette personne / elle me coache.
  select jsonb_build_object('relationship_id', r.id, 'status', r.status, 'initiated_by_me', r.initiated_by = v_me)
    into v_as_coach
    from public.coaching_relationships r
   where r.coach_id = v_me and r.student_id = v_profile.id and r.status in ('pending', 'active')
   order by r.created_at desc limit 1;
  select jsonb_build_object('relationship_id', r.id, 'status', r.status, 'initiated_by_me', r.initiated_by = v_me)
    into v_as_student
    from public.coaching_relationships r
   where r.student_id = v_me and r.coach_id = v_profile.id and r.status in ('pending', 'active')
   order by r.created_at desc limit 1;

  return jsonb_build_object(
    'profile', to_jsonb(v_profile),
    'relationship', jsonb_build_object(
      'is_me', v_profile.id = v_me,
      'following', coalesce(v_follow::text, 'none'),
      'followed_by', v_followed_by,
      'blocked_by_me', private.has_blocked(v_me, v_profile.id)
    ),
    'permissions', jsonb_build_object(
      'can_view_content', v_can_content,
      'can_view_workouts', v_profile.id = v_me
        or private.can_view_audience(v_profile.id, coalesce(v_settings.workouts_visibility, 'private'))
        or private.coach_has_access(v_profile.id, 'workouts'),
      'can_view_records', private.can_view_records(v_profile.id),
      'can_compare', v_profile.id <> v_me
        and coalesce(v_settings.allow_comparisons, false)
        and private.can_view_records(v_profile.id)
        and coalesce((select allow_comparisons from public.user_settings where user_id = v_me), false)
    ),
    'coach', v_coach,
    'coaching', v_coaching,
    'coaching_links', jsonb_build_object('as_coach', v_as_coach, 'as_student', v_as_student)
  );
end;
$function$;

-- 3. Programme créé directement pour un élève -----------------------------------
create or replace function public.create_program_for_student(p_student_id uuid, p_program jsonb)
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
  if not exists (
    select 1 from public.coaching_relationships
    where coach_id = v_me and student_id = p_student_id and status = 'active'
  ) then
    raise exception 'not_your_student' using errcode = '42501';
  end if;
  -- Création uniquement : un identifiant existant (programme de quelqu'un d'autre ou modèle) est refusé.
  if p_program ? 'id' and exists (select 1 from public.training_programs where id = (p_program ->> 'id')::uuid) then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  v_id := public.save_program(p_program || jsonb_build_object('status', 'active'));
  update public.training_programs
     set assigned_to = p_student_id, start_date = coalesce(start_date, current_date)
   where id = v_id and owner_id = v_me;

  perform private.notify(p_student_id, v_me, 'program_assigned', 'program', v_id,
                         jsonb_build_object('program_name', btrim(p_program ->> 'name')));
  return v_id;
end;
$$;

-- 4. Bilans : mensurations complètes ---------------------------------------------
alter table public.body_measurements
  alter column bodyweight_kg drop not null,
  add column body_fat_pct numeric(4, 1),
  add column neck_cm numeric(5, 1),
  add column shoulders_cm numeric(5, 1),
  add column chest_cm numeric(5, 1),
  add column waist_cm numeric(5, 1),
  add column hips_cm numeric(5, 1),
  add column arm_cm numeric(5, 1),
  add column thigh_cm numeric(5, 1),
  add column calf_cm numeric(5, 1),
  add column notes text,
  add column updated_at timestamptz not null default now(),
  add constraint body_measurements_body_fat check (body_fat_pct is null or body_fat_pct between 2 and 75),
  add constraint body_measurements_girths check (
    (neck_cm is null or neck_cm between 15 and 100)
    and (shoulders_cm is null or shoulders_cm between 50 and 250)
    and (chest_cm is null or chest_cm between 40 and 250)
    and (waist_cm is null or waist_cm between 30 and 250)
    and (hips_cm is null or hips_cm between 40 and 250)
    and (arm_cm is null or arm_cm between 10 and 90)
    and (thigh_cm is null or thigh_cm between 20 and 150)
    and (calf_cm is null or calf_cm between 15 and 80)
  ),
  add constraint body_measurements_notes_length check (notes is null or char_length(notes) <= 1000),
  add constraint body_measurements_not_empty check (
    num_nonnulls(bodyweight_kg, body_fat_pct, neck_cm, shoulders_cm, chest_cm, waist_cm, hips_cm, arm_cm, thigh_cm, calf_cm) > 0
  );

create trigger body_measurements_set_updated_at
  before update on public.body_measurements
  for each row execute function private.set_updated_at();

-- Comparaison : poids de corps = dernier bilan où il est renseigné.
CREATE OR REPLACE FUNCTION public.compare_with_user(p_other uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_my_bw numeric;
  v_other_bw numeric;
begin
  if v_me is null or p_other is null or p_other = v_me then
    raise exception 'invalid_request' using errcode = '22023';
  end if;
  if not coalesce((select allow_comparisons from public.user_settings where user_id = v_me), false)
     or not coalesce((select allow_comparisons from public.user_settings where user_id = p_other), false)
     or not private.can_view_records(p_other) then
    raise exception 'comparison_not_allowed' using errcode = '42501';
  end if;

  select bodyweight_kg into v_my_bw from public.body_measurements
   where user_id = v_me and bodyweight_kg is not null order by measured_on desc limit 1;
  if private.can_view_body_metrics(p_other) then
    select bodyweight_kg into v_other_bw from public.body_measurements
     where user_id = p_other and bodyweight_kg is not null order by measured_on desc limit 1;
  end if;

  return jsonb_build_object(
    'me', jsonb_build_object('bodyweight_kg', v_my_bw),
    'other', jsonb_build_object('bodyweight_kg', v_other_bw),
    'lifts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'exercise_id', e.id, 'slug', e.slug, 'name', e.name, 'translations', e.translations,
               'tracking_type', e.tracking_type,
               'me', jsonb_build_object(
                 'max_weight', (select value from public.personal_records where user_id = v_me and exercise_id = e.id and record_type = 'max_weight' and is_current),
                 'estimated_1rm', (select value from public.personal_records where user_id = v_me and exercise_id = e.id and record_type = 'estimated_1rm' and is_current),
                 'max_reps', (select value from public.personal_records where user_id = v_me and exercise_id = e.id and record_type = 'max_reps' and is_current)
               ),
               'other', jsonb_build_object(
                 'max_weight', (select value from public.personal_records where user_id = p_other and exercise_id = e.id and record_type = 'max_weight' and is_current),
                 'estimated_1rm', (select value from public.personal_records where user_id = p_other and exercise_id = e.id and record_type = 'estimated_1rm' and is_current),
                 'max_reps', (select value from public.personal_records where user_id = p_other and exercise_id = e.id and record_type = 'max_reps' and is_current)
               )
             ) order by array_position(array[
               'barbell_bench_press', 'barbell_back_squat', 'barbell_deadlift', 'overhead_press', 'pull_up', 'dip'
             ], e.slug))
      from public.exercises e
      where e.slug in ('barbell_bench_press', 'barbell_back_squat', 'barbell_deadlift', 'overhead_press', 'pull_up', 'dip')
    ), '[]'::jsonb)
  );
end;
$function$;

-- 5. Privilèges explicites (les nouveaux projets n'accordent rien par défaut) --------
revoke all on function public.delete_coach_profile() from public, anon;
grant execute on function public.delete_coach_profile() to authenticated, service_role;
revoke all on function public.create_program_for_student(uuid, jsonb) from public, anon;
grant execute on function public.create_program_for_student(uuid, jsonb) to authenticated, service_role;
revoke all on function private.coach_profiles_end_relationships() from public, anon;
grant execute on function private.coach_profiles_end_relationships() to authenticated, service_role;
