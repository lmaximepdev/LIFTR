#!/usr/bin/env node
// Génère supabase/migrations/20261130100800_reference_data.sql à partir de
// supabase/data/exercise-library.mjs (bibliothèque d'exercices + badges).
// Idempotent : upsert par slug. Usage : node scripts/generate-reference-data.mjs
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ACHIEVEMENTS, EXERCISES } from '../supabase/data/exercise-library.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'supabase/migrations/20261130100800_reference_data.sql');

const MUSCLES = new Set([
  'chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings',
  'glutes', 'calves', 'abs', 'traps', 'lower_back', 'adductors', 'full_body', 'cardio',
]);
const EQUIPMENT = new Set([
  'barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band',
  'smith_machine', 'ez_bar', 'trap_bar', 'plate', 'other',
]);
const TRACKING = new Set(['weight_reps', 'reps_only', 'weighted_bodyweight', 'assisted_bodyweight', 'duration']);

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const arr = (values, type) => `array[${values.map(q).join(', ')}]::${type}[]`;
const json = (obj) => `${q(JSON.stringify(obj))}::jsonb`;

const slugs = new Set();
const exerciseRows = EXERCISES.map((e) => {
  if (slugs.has(e.slug)) throw new Error(`duplicate slug ${e.slug}`);
  slugs.add(e.slug);
  if (!MUSCLES.has(e.primary)) throw new Error(`bad muscle ${e.primary} (${e.slug})`);
  e.secondary.forEach((m) => { if (!MUSCLES.has(m)) throw new Error(`bad muscle ${m} (${e.slug})`); });
  if (!EQUIPMENT.has(e.equipment)) throw new Error(`bad equipment ${e.equipment} (${e.slug})`);
  if (!TRACKING.has(e.tracking)) throw new Error(`bad tracking ${e.tracking} (${e.slug})`);
  for (const lang of ['en', 'fr']) {
    const t = e[lang];
    if (!t?.name || !t?.desc || !Array.isArray(t.steps) || t.steps.length < 2) {
      throw new Error(`incomplete ${lang} content for ${e.slug}`);
    }
  }
  const translations = { fr: { name: e.fr.name, description: e.fr.desc, instructions: e.fr.steps } };
  return `  (${q(e.slug)}, ${q(e.en.name)}, ${q(e.en.desc)}, ${arr(e.en.steps, 'text')}, ${json(translations)}, `
    + `${q(e.primary)}, ${arr(e.secondary, 'public.muscle_group')}, ${q(e.equipment)}, ${q(e.tracking)}, ${q(e.mechanics)})`;
});

const achievementRows = ACHIEVEMENTS.map(([slug, category, metric, threshold, tier, icon, enName, enDesc, frName, frDesc], i) =>
  `  (${q(slug)}, ${q(category)}, ${q(enName)}, ${q(enDesc)}, ${json({ fr: { name: frName, description: frDesc } })}, `
  + `${q(icon)}, ${tier}, ${q(metric)}, ${threshold}, ${i})`);

const sql = `-- =============================================================================
-- LIFTR — 09. Données de référence (PRODUCTION) : bibliothèque d'exercices,
-- badges, challenges officiels et tâches planifiées.
-- FICHIER GÉNÉRÉ par scripts/generate-reference-data.mjs — ne pas éditer à la main.
-- ${EXERCISES.length} exercices, ${ACHIEVEMENTS.length} badges.
-- =============================================================================

insert into public.exercises (
  slug, name, description, instructions, translations,
  primary_muscle, secondary_muscles, equipment, tracking_type, mechanics
) values
${exerciseRows.join(',\n')}
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  instructions = excluded.instructions,
  translations = excluded.translations,
  primary_muscle = excluded.primary_muscle,
  secondary_muscles = excluded.secondary_muscles,
  equipment = excluded.equipment,
  tracking_type = excluded.tracking_type,
  mechanics = excluded.mechanics;

insert into public.achievements (
  slug, category, name, description, translations, icon, tier, metric, threshold, sort_order
) values
${achievementRows.join(',\n')}
on conflict (slug) do update set
  category = excluded.category,
  name = excluded.name,
  description = excluded.description,
  translations = excluded.translations,
  icon = excluded.icon,
  tier = excluded.tier,
  metric = excluded.metric,
  threshold = excluded.threshold,
  sort_order = excluded.sort_order;

-- Challenges officiels de la période en cours (et suivante).
select private.ensure_official_challenges();

-- Tâches planifiées (pg_cron). Re-planifier un nom existant remplace la tâche.
select cron.schedule('liftr-official-challenges', '5 0 * * *', $cron$select private.ensure_official_challenges()$cron$);
select cron.schedule('liftr-challenge-starts', '*/15 * * * *', $cron$select private.notify_challenge_starts()$cron$);
`;

writeFileSync(out, sql);
console.log(`Wrote ${out} (${EXERCISES.length} exercises, ${ACHIEVEMENTS.length} achievements)`);
