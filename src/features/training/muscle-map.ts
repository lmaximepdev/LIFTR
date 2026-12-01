/**
 * Correspondance entre nos groupes musculaires et les zones du schéma anatomique 2D
 * (react-native-body-highlighter, licence MIT) — retour n°26.
 */
import type { MuscleGroup } from './types';

export type BodySlug =
  | 'abs' | 'adductors' | 'ankles' | 'biceps' | 'calves' | 'chest' | 'deltoids' | 'feet' | 'forearm' | 'gluteal'
  | 'hair' | 'hamstring' | 'hands' | 'head' | 'knees' | 'lower-back' | 'neck' | 'obliques' | 'quadriceps'
  | 'tibialis' | 'trapezius' | 'triceps' | 'upper-back';

/** Toutes les zones dessinées : on leur applique les couleurs du thème (les dessins ont des gris fixes). */
const ALL_PARTS: BodySlug[] = [
  'abs', 'adductors', 'ankles', 'biceps', 'calves', 'chest', 'deltoids', 'feet', 'forearm', 'gluteal', 'hair',
  'hamstring', 'hands', 'head', 'knees', 'lower-back', 'neck', 'obliques', 'quadriceps', 'tibialis', 'trapezius',
  'triceps', 'upper-back',
];

const ALL_MUSCLES: BodySlug[] = [
  'chest', 'abs', 'obliques', 'deltoids', 'biceps', 'triceps', 'forearm', 'trapezius', 'upper-back', 'lower-back',
  'gluteal', 'quadriceps', 'hamstring', 'adductors', 'calves',
];

export const MUSCLE_SLUGS: Record<MuscleGroup, BodySlug[]> = {
  chest: ['chest'],
  back: ['upper-back'],
  shoulders: ['deltoids'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearm'],
  quadriceps: ['quadriceps'],
  hamstrings: ['hamstring'],
  glutes: ['gluteal'],
  calves: ['calves'],
  abs: ['abs', 'obliques'],
  traps: ['trapezius'],
  lower_back: ['lower-back'],
  adductors: ['adductors'],
  full_body: ALL_MUSCLES,
  // Le cardio sollicite surtout le cœur : seuls les muscles secondaires sont colorés.
  cardio: [],
};

/** Zones à colorer : intensité 2 = muscle principal, 1 = secondaire (le principal l'emporte). */
export function bodyHighlights(primary: MuscleGroup, secondary: MuscleGroup[]): { slug: BodySlug; intensity: 1 | 2 }[] {
  const map = new Map<BodySlug, 1 | 2>();
  for (const muscle of secondary) for (const slug of MUSCLE_SLUGS[muscle] ?? []) map.set(slug, 1);
  for (const slug of MUSCLE_SLUGS[primary] ?? []) map.set(slug, 2);
  return [...map.entries()].map(([slug, intensity]) => ({ slug, intensity }));
}

/** Couleur de chaque zone selon le thème : principal, secondaire ou repos. */
export function bodyPartFills(
  primary: MuscleGroup,
  secondary: MuscleGroup[],
  palette: { rest: string; secondary: string; primary: string },
): { slug: BodySlug; styles: { fill: string } }[] {
  const highlights = new Map(bodyHighlights(primary, secondary).map((h) => [h.slug, h.intensity]));
  return ALL_PARTS.map((slug) => {
    const intensity = highlights.get(slug);
    const fill = intensity === 2 ? palette.primary : intensity === 1 ? palette.secondary : palette.rest;
    return { slug, styles: { fill } };
  });
}
