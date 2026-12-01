-- =============================================================================
-- Ressenti de l'effort (RPE) noté de 0 à 10 sur chaque série (retour de test n°13).
-- 10 = effort maximal (aucune répétition de plus possible), 8 ≈ 2 en réserve,
-- 0 = aucun effort. Le coach le lit dans le détail des séances partagées.
-- =============================================================================
alter table public.workout_sets
  drop constraint workout_sets_rpe,
  add constraint workout_sets_rpe check (rpe is null or rpe between 0 and 10);
