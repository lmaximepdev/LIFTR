import { isMetricValueValid, metricSeries, metricSummary, trackedMetrics, type BodyCheckin } from '@/features/body/metrics';

const checkin = (measured_on: string, values: Partial<BodyCheckin>): BodyCheckin =>
  ({
    id: measured_on, user_id: 'u', measured_on, created_at: '', updated_at: '', notes: null,
    bodyweight_kg: null, body_fat_pct: null, neck_cm: null, shoulders_cm: null, chest_cm: null,
    waist_cm: null, hips_cm: null, arm_cm: null, thigh_cm: null, calf_cm: null,
    ...values,
  }) as BodyCheckin;

describe('bilans : courbes et évolution (retour n°16)', () => {
  const list = [
    checkin('2026-11-15', { bodyweight_kg: 80.4, waist_cm: 84 }),
    checkin('2026-10-01', { bodyweight_kg: 82, waist_cm: 86.5, arm_cm: 36 }),
    checkin('2026-12-01', { bodyweight_kg: 79.6 }),
  ];

  it('trie les points par date et ignore les mesures absentes', () => {
    expect(metricSeries(list, 'bodyweight_kg').map((p) => p.y)).toEqual([82, 80.4, 79.6]);
    expect(metricSeries(list, 'waist_cm').map((p) => p.y)).toEqual([86.5, 84]);
    expect(metricSeries(list, 'arm_cm')).toHaveLength(1);
    expect(metricSeries(list, 'calf_cm')).toHaveLength(0);
  });

  it('calcule la dernière valeur et l’évolution', () => {
    expect(metricSummary(metricSeries(list, 'bodyweight_kg'))).toEqual({ latest: 79.6, sinceStart: -2.4, sincePrevious: -0.8, count: 3 });
    expect(metricSummary(metricSeries(list, 'arm_cm'))).toEqual({ latest: 36, sinceStart: 0, sincePrevious: null, count: 1 });
    expect(metricSummary([])).toBeNull();
  });

  it('ne liste que les mesures suivies, dans l’ordre d’affichage', () => {
    expect(trackedMetrics(list)).toEqual(['bodyweight_kg', 'waist_cm', 'arm_cm']);
  });

  it('applique les bornes du serveur', () => {
    expect(isMetricValueValid('waist_cm', 70)).toBe(true);
    expect(isMetricValueValid('waist_cm', 400)).toBe(false);
    expect(isMetricValueValid('body_fat_pct', 1)).toBe(false);
    expect(isMetricValueValid('arm_cm', null)).toBe(true);
  });
});
