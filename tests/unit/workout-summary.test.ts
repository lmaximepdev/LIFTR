import { activityDay, improvedRecords, recordDelta, recordUnit } from '@/features/social/workout-summary';

describe('résumé de séance publiée (retour n°5)', () => {
  it('ne met en avant que les records réellement battus, du plus parlant au moins parlant', () => {
    const records = improvedRecords([
      { exercise_id: 'a', record_type: 'max_reps', value: 12, previous_value: 10 },
      { exercise_id: 'b', record_type: 'max_weight', value: 100, previous_value: 97.5 },
      { exercise_id: 'c', record_type: 'max_weight', value: 60, previous_value: null }, // première fois
      { exercise_id: 'd', record_type: 'estimated_1rm', value: 110, previous_value: 110 }, // égalité
    ]);
    expect(records.map((r) => r.exercise_id)).toEqual(['b', 'a']);
    expect(improvedRecords(null)).toEqual([]);
  });

  it('calcule la progression et son unité', () => {
    expect(recordDelta({ exercise_id: 'b', record_type: 'max_weight', value: 100, previous_value: 97.5 })).toBe(2.5);
    expect(recordUnit('max_weight')).toBe('kg');
    expect(recordUnit('max_set_volume')).toBe('kg');
    expect(recordUnit('max_reps')).toBe('reps');
    expect(recordUnit('max_duration')).toBe('seconds');
  });

  it('date d’activité : aujourd’hui, hier, sinon date complète (jour local)', () => {
    const now = new Date(2026, 11, 1, 13, 14);
    expect(activityDay(new Date(2026, 11, 1, 7, 0).toISOString(), now)).toBe('today');
    expect(activityDay(new Date(2026, 10, 30, 23, 59).toISOString(), now)).toBe('yesterday');
    expect(activityDay(new Date(2026, 10, 29, 16, 44).toISOString(), now)).toBe('date');
  });
});
