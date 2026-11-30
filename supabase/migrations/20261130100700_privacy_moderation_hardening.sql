-- =============================================================================
-- LIFTR — 08. RGPD (export), comparaisons, statistiques de profil,
-- monétisation (préparée), modération, durcissement des privilèges, temps réel.
-- =============================================================================
set check_function_bodies = off;

-- -----------------------------------------------------------------------------
-- Statistiques publiques d'un profil (selon les autorisations du visiteur)
-- -----------------------------------------------------------------------------
create or replace function public.get_profile_stats(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_can_workouts boolean;
  v_can_records boolean;
begin
  if (select auth.uid()) is null or private.has_blocked(p_user_id, (select auth.uid())) then
    return null;
  end if;
  v_can_workouts := p_user_id = (select auth.uid())
    or private.can_view_audience(p_user_id, private.setting_visibility(p_user_id, 'workouts'))
    or private.coach_has_access(p_user_id, 'workouts');
  v_can_records := private.can_view_records(p_user_id);

  return jsonb_build_object(
    'can_view_workouts', v_can_workouts,
    'can_view_records', v_can_records,
    'last_30_days', case when v_can_workouts then (
      select jsonb_build_object(
        'workouts', count(*),
        'volume_kg', coalesce(sum(total_volume_kg), 0),
        'duration_seconds', coalesce(sum(duration_seconds), 0)
      )
      from public.workouts where user_id = p_user_id and started_at >= now() - interval '30 days'
    ) end,
    'muscles', case when v_can_workouts then coalesce((
      select jsonb_agg(jsonb_build_object('muscle', m.muscle, 'sets', m.sets) order by m.sets desc)
      from (
        select e.primary_muscle as muscle, count(*) as sets
        from public.workout_sets s
        join public.exercises e on e.id = s.exercise_id
        where s.user_id = p_user_id and s.completed_at >= now() - interval '90 days' and s.set_type <> 'warmup'
        group by e.primary_muscle
      ) m
    ), '[]'::jsonb) end,
    'top_records', case when v_can_records then coalesce((
      select jsonb_agg(r order by r ->> 'value' desc)
      from (
        select jsonb_build_object(
                 'exercise_id', pr.exercise_id, 'exercise_name', e.name, 'translations', e.translations,
                 'slug', e.slug, 'value', pr.value, 'reps', pr.reps, 'achieved_at', pr.achieved_at
               ) as r
        from public.personal_records pr
        join public.exercises e on e.id = pr.exercise_id
        where pr.user_id = p_user_id and pr.is_current and pr.record_type = 'max_weight'
        order by pr.value desc
        limit 6
      ) t
    ), '[]'::jsonb) end,
    'achievements', coalesce((
      select jsonb_agg(jsonb_build_object(
               'slug', a.slug, 'name', a.name, 'translations', a.translations, 'icon', a.icon,
               'tier', a.tier, 'unlocked_at', ua.unlocked_at
             ) order by ua.unlocked_at desc)
      from public.user_achievements ua
      join public.achievements a on a.id = ua.achievement_id
      where ua.user_id = p_user_id and private.can_view_profile_content(p_user_id)
    ), '[]'::jsonb)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Comparaison entre deux sportifs (consentement des deux côtés requis).
-- Ce n'est ni un classement médical ni une mesure absolue du niveau.
-- -----------------------------------------------------------------------------
create or replace function public.compare_with_user(p_other uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
   where user_id = v_me order by measured_on desc limit 1;
  if private.can_view_body_metrics(p_other) then
    select bodyweight_kg into v_other_bw from public.body_measurements
     where user_id = p_other order by measured_on desc limit 1;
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
$$;

-- -----------------------------------------------------------------------------
-- RGPD : export de toutes mes données (format JSON portable)
-- -----------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
    'push_devices', coalesce((select jsonb_agg(jsonb_build_object('platform', t.platform, 'device_name', t.device_name, 'created_at', t.created_at)) from public.push_tokens t where t.user_id = v_me), '[]')
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Monétisation (préparée, inactive) : écrite uniquement côté serveur (webhooks).
-- -----------------------------------------------------------------------------
create table public.subscriptions (
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan text not null,
  status text not null,
  provider text not null,
  provider_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, plan),
  constraint subscriptions_plan check (plan in ('premium', 'coach_pro')),
  constraint subscriptions_status check (status in ('active', 'trialing', 'past_due', 'canceled', 'expired')),
  constraint subscriptions_provider check (provider in ('stripe', 'apple', 'google', 'manual'))
);

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function private.set_updated_at();

alter table public.subscriptions enable row level security;
create policy subscriptions_select_own on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.subscriptions from anon, authenticated;

create or replace function public.my_entitlements()
returns text[]
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(array_agg(plan), '{}')
  from public.subscriptions
  where user_id = (select auth.uid())
    and status in ('active', 'trialing')
    and (current_period_end is null or current_period_end > now());
$$;

-- -----------------------------------------------------------------------------
-- Modération (rôles moderator/admin attribués côté serveur)
-- -----------------------------------------------------------------------------
create or replace function public.moderate_content(
  p_target_type public.report_target, p_target_id uuid, p_status public.moderation_status, p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_moderator() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_target_type = 'post' then
    update public.posts set moderation_status = p_status where id = p_target_id;
  elsif p_target_type = 'comment' then
    update public.comments set moderation_status = p_status where id = p_target_id;
  else
    raise exception 'unsupported_target' using errcode = '22023';
  end if;
  update public.reports
     set status = 'resolved', resolution_note = coalesce(p_note, resolution_note),
         reviewed_by = (select auth.uid()), reviewed_at = now()
   where target_type = p_target_type and target_id = p_target_id and status in ('open', 'reviewing');
end;
$$;

create or replace function public.dismiss_report(p_report_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_moderator() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.reports
     set status = 'dismissed', resolution_note = p_note, reviewed_by = (select auth.uid()), reviewed_at = now()
   where id = p_report_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Durcissement des privilèges
-- -----------------------------------------------------------------------------
-- L'application exige une session : aucun accès anonyme aux tables.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- Fonctions : rien pour anon/public, sauf la vérification de pseudo (inscription).
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.is_username_available(text) to anon;

-- Schéma privé : non exposé par l'API ; exécutable par authenticated uniquement
-- parce que les politiques RLS et les RPC « invoker » en ont besoin.
revoke execute on all functions in schema private from public, anon;
alter default privileges in schema private revoke execute on functions from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Temps réel (RLS appliquée aux abonnés)
-- -----------------------------------------------------------------------------
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.video_comments;
