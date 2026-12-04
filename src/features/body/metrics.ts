/** Bilans : mesures suivies, séries de points pour les courbes et évolution (retour n°16). */
import type { Tables } from '@/types/database';

export interface CheckinPhoto {
  id: string;
  object_path: string;
  created_at: string;
}

/** Bilan avec ses photos (retour n°30), privées : la personne et son coach si elle partage. */
export type BodyCheckin = Tables<'body_measurements'> & { photos?: CheckinPhoto[] };

export const BODY_METRICS = [
  { key: 'bodyweight_kg', unit: 'kg' },
  { key: 'body_fat_pct', unit: '%' },
  { key: 'waist_cm', unit: 'cm' },
  { key: 'chest_cm', unit: 'cm' },
  { key: 'hips_cm', unit: 'cm' },
  { key: 'arm_cm', unit: 'cm' },
  { key: 'thigh_cm', unit: 'cm' },
  { key: 'calf_cm', unit: 'cm' },
  { key: 'shoulders_cm', unit: 'cm' },
  { key: 'neck_cm', unit: 'cm' },
] as const;

export type BodyMetricKey = (typeof BODY_METRICS)[number]['key'];
export type BodyMetricUnit = (typeof BODY_METRICS)[number]['unit'];

/** Bornes acceptées par le serveur (contraintes de body_measurements), en unités de base. */
export const METRIC_BOUNDS: Record<BodyMetricKey, [number, number]> = {
  bodyweight_kg: [20, 400],
  body_fat_pct: [2, 75],
  neck_cm: [15, 100],
  shoulders_cm: [50, 250],
  chest_cm: [40, 250],
  waist_cm: [30, 250],
  hips_cm: [40, 250],
  arm_cm: [10, 90],
  thigh_cm: [20, 150],
  calf_cm: [15, 80],
};

export interface MetricPoint {
  x: number; // date du bilan (ms, midi UTC pour éviter les décalages de fuseau)
  y: number;
}

/** Date « AAAA-MM-JJ » → horodatage stable (midi UTC). */
export function dayTimestamp(day: string): number {
  return Date.parse(`${day}T12:00:00Z`);
}

/** Points d'une mesure, du plus ancien au plus récent, sans les bilans où elle est absente. */
export function metricSeries(checkins: Pick<BodyCheckin, 'measured_on' | BodyMetricKey>[], key: BodyMetricKey): MetricPoint[] {
  return checkins
    .filter((c) => c[key] !== null && c[key] !== undefined)
    .map((c) => ({ x: dayTimestamp(c.measured_on), y: Number(c[key]) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .sort((a, b) => a.x - b.x);
}

export interface MetricSummary {
  latest: number;
  /** Évolution depuis le premier bilan (arrondie au dixième). */
  sinceStart: number;
  /** Évolution depuis le bilan précédent (null s'il n'y en a qu'un). */
  sincePrevious: number | null;
  count: number;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export function metricSummary(points: MetricPoint[]): MetricSummary | null {
  if (points.length === 0) return null;
  const latest = points[points.length - 1].y;
  const previous = points.length > 1 ? points[points.length - 2].y : null;
  return {
    latest,
    sinceStart: round1(latest - points[0].y),
    sincePrevious: previous === null ? null : round1(latest - previous),
    count: points.length,
  };
}

/** Mesures présentes dans au moins un bilan, dans l'ordre d'affichage. */
export function trackedMetrics(checkins: Pick<BodyCheckin, BodyMetricKey>[]): BodyMetricKey[] {
  return BODY_METRICS.map((m) => m.key).filter((key) => checkins.some((c) => c[key] !== null && c[key] !== undefined));
}

/** Valeur saisie dans les bornes du serveur ? (null = champ vide, accepté). */
export function isMetricValueValid(key: BodyMetricKey, value: number | null): boolean {
  if (value === null) return true;
  const [min, max] = METRIC_BOUNDS[key];
  return value >= min && value <= max;
}
