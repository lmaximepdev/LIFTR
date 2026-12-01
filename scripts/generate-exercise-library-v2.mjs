#!/usr/bin/env node
// Génère supabase/migrations/20261202120000_exercise_library_v2.sql (retour n°21) :
// colonne « discipline », 110 nouveaux exercices système (cardio, poids du corps,
// cross-training, kettlebell, haltérophilie, pliométrie, gainage, mobilité) et
// discipline des exercices de la v1. Idempotent : upsert par slug.
// Usage : node scripts/generate-exercise-library-v2.mjs
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { EXERCISES } from '../supabase/data/exercise-library.mjs';
import { DISCIPLINES, EXERCISES_V2, V1_DISCIPLINES } from '../supabase/data/exercise-library-v2.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'supabase/migrations/20261202120000_exercise_library_v2.sql');
const MUSCLES = new Set(['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'abs', 'traps', 'lower_back', 'adductors', 'full_body', 'cardio']);
const EQUIPMENT = new Set(['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'band', 'smith_machine', 'ez_bar', 'trap_bar', 'plate', 'other']);
const TRACKING = new Set(['weight_reps', 'reps_only', 'weighted_bodyweight', 'assisted_bodyweight', 'duration']);
const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const arr = (values, type) => `array[${values.map(q).join(', ')}]::${type}[]`;
const json = (obj) => `${q(JSON.stringify(obj))}::jsonb`;

const v1 = new Set(EXERCISES.map((e) => e.slug));
const seen = new Set();
for (const slug of Object.keys(V1_DISCIPLINES)) if (!v1.has(slug)) throw new Error(`unknown v1 slug ${slug}`);
for (const [slug, d] of Object.entries(V1_DISCIPLINES)) if (!DISCIPLINES.includes(d)) throw new Error(`bad discipline ${slug}`);
const rows = EXERCISES_V2.map((e) => {
  if (v1.has(e.slug) || seen.has(e.slug)) throw new Error(`duplicate slug ${e.slug}`);
  seen.add(e.slug);
  if (!/^[a-z0-9_]+$/.test(e.slug)) throw new Error(`bad slug ${e.slug}`);
  if (!MUSCLES.has(e.primary) || e.secondary.some((m) => !MUSCLES.has(m))) throw new Error(`bad muscle ${e.slug}`);
  if (!EQUIPMENT.has(e.equipment)) throw new Error(`bad equipment ${e.slug}`);
  if (!TRACKING.has(e.tracking)) throw new Error(`bad tracking ${e.slug}`);
  if (e.mechanics !== null && !['compound', 'isolation'].includes(e.mechanics)) throw new Error(`bad mechanics ${e.slug}`);
  if (!DISCIPLINES.includes(e.discipline)) throw new Error(`bad discipline ${e.slug}`);
  for (const lang of ['en', 'fr']) {
    const t = e[lang];
    if (!t.name || t.name.length > 80 || !t.desc || t.desc.length > 2000 || t.steps.length < 2 || t.steps.length > 20) throw new Error(`bad text ${e.slug} ${lang}`);
  }
  const translations = { fr: { name: e.fr.name, description: e.fr.desc, instructions: e.fr.steps } };
  return `  (${q(e.slug)}, ${q(e.en.name)}, ${q(e.en.desc)}, ${arr(e.en.steps, 'text')}, ${json(translations)}, `
    + `${q(e.primary)}::public.muscle_group, ${arr(e.secondary, 'public.muscle_group')}, ${q(e.equipment)}::public.equipment_type, `
    + `${q(e.tracking)}::public.tracking_type, ${q(e.mechanics)}, ${q(e.discipline)})`;
});

const v1Cases = Object.entries(V1_DISCIPLINES).map(([slug, d]) => `    when ${q(slug)} then ${q(d)}`).join('\n');
const sql = `-- =============================================================================
-- Bibliothèque d'exercices v2 (retour n°21) — FICHIER GÉNÉRÉ, ne pas éditer :
-- node scripts/generate-exercise-library-v2.mjs
-- ${EXERCISES_V2.length} nouveaux exercices (total ${EXERCISES.length + EXERCISES_V2.length}) et une discipline par exercice système
-- pour filtrer la bibliothèque : ${DISCIPLINES.join(', ')}.
-- =============================================================================

alter table public.exercises add column if not exists discipline text;
alter table public.exercises drop constraint if exists exercises_discipline;
alter table public.exercises add constraint exercises_discipline
  check (discipline is null or discipline in (${DISCIPLINES.map(q).join(', ')}));
create index if not exists exercises_discipline_idx on public.exercises (discipline) where discipline is not null;

insert into public.exercises (
  slug, name, description, instructions, translations,
  primary_muscle, secondary_muscles, equipment, tracking_type, mechanics, discipline
) values
${rows.join(',\n')}
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  instructions = excluded.instructions,
  translations = excluded.translations,
  primary_muscle = excluded.primary_muscle,
  secondary_muscles = excluded.secondary_muscles,
  equipment = excluded.equipment,
  tracking_type = excluded.tracking_type,
  mechanics = excluded.mechanics,
  discipline = excluded.discipline;

-- Discipline des exercices de la v1 (musculation par défaut).
update public.exercises set discipline = case slug
${v1Cases}
    else 'strength' end
 where owner_id is null and slug in (${[...v1].map(q).join(', ')});
`;
writeFileSync(out, sql);
console.log(`écrit ${out} : ${EXERCISES_V2.length} nouveaux exercices, total ${EXERCISES.length + EXERCISES_V2.length}`);
