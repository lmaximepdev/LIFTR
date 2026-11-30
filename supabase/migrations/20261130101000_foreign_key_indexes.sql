-- =============================================================================
-- Index des clés étrangères signalées par l'audit de performance Supabase.
-- Accélèrent les jointures (fil, programmes, vidéos de coaching) et surtout les
-- suppressions en cascade (suppression de compte, d'exercice, de publication)
-- qui, sans index, parcourent toute la table enfant.
-- =============================================================================
create index if not exists challenge_participants_invited_by_fk_idx on public.challenge_participants (invited_by);
create index if not exists challenges_achievement_id_fk_idx on public.challenges (achievement_id);
create index if not exists challenges_exercise_id_fk_idx on public.challenges (exercise_id);
create index if not exists personal_records_exercise_id_fk_idx on public.personal_records (exercise_id);
create index if not exists posts_challenge_id_fk_idx on public.posts (challenge_id);
create index if not exists program_exercises_exercise_id_fk_idx on public.program_exercises (exercise_id);
create index if not exists reports_reviewed_by_fk_idx on public.reports (reviewed_by);
create index if not exists saved_posts_post_id_fk_idx on public.saved_posts (post_id);
create index if not exists template_exercises_exercise_id_fk_idx on public.template_exercises (exercise_id);
create index if not exists training_programs_source_program_id_fk_idx on public.training_programs (source_program_id);
create index if not exists user_achievements_achievement_id_fk_idx on public.user_achievements (achievement_id);
create index if not exists video_comments_author_id_fk_idx on public.video_comments (author_id);
create index if not exists video_submissions_exercise_id_fk_idx on public.video_submissions (exercise_id);
create index if not exists video_submissions_relationship_id_fk_idx on public.video_submissions (relationship_id);
create index if not exists video_submissions_workout_id_fk_idx on public.video_submissions (workout_id);
create index if not exists workout_sets_exercise_id_fk_idx on public.workout_sets (exercise_id);
create index if not exists workouts_program_day_id_fk_idx on public.workouts (program_day_id);
create index if not exists workouts_template_id_fk_idx on public.workouts (template_id);
