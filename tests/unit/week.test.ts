import { startOfIsoWeek, workoutsByWeekday } from '@/features/training/week';

// Mercredi 2 décembre 2026, 15:00 (heure locale).
const now = new Date(2026, 11, 2, 15, 0);
const at = (day: number, hour = 18) => new Date(2026, 11, day, hour).toISOString();

describe('semaine en cours (retour n°18)', () => {
  it('commence le lundi à 00:00, même un dimanche', () => {
    expect(startOfIsoWeek(now)).toEqual(new Date(2026, 10, 30, 0, 0));
    expect(startOfIsoWeek(new Date(2026, 11, 6, 23, 30))).toEqual(new Date(2026, 10, 30, 0, 0));
    expect(startOfIsoWeek(new Date(2026, 10, 30, 0, 5))).toEqual(new Date(2026, 10, 30, 0, 0));
  });

  it('regroupe les séances par jour et ignore les autres semaines', () => {
    const byDay = workoutsByWeekday(
      [
        { id: 'invalid-date', started_at: 'not-a-date', program_id: null, program_day_id: null },
        { id: 'monday', started_at: new Date(2026, 10, 30, 7).toISOString(), program_id: 'p', program_day_id: 'd1' },
        { id: 'wednesday', started_at: at(2), program_id: null, program_day_id: null },
        { id: 'last-sunday', started_at: new Date(2026, 10, 29, 20).toISOString(), program_id: null, program_day_id: null },
        { id: 'next-monday', started_at: at(7, 8), program_id: null, program_day_id: null },
      ],
      now,
    );
    expect([...byDay.keys()].sort()).toEqual([1, 3]);
    expect(byDay.get(1)?.map((w) => w.id)).toEqual(['monday']);
    expect(byDay.get(1)?.[0]?.program_day_id).toBe('d1');
  });

  it('ne compte pas deux fois une séance envoyée puis encore en file locale', () => {
    const same = { id: 'w1', started_at: at(2), program_id: null, program_day_id: null };
    expect(workoutsByWeekday([same, { ...same }], now).get(3)).toHaveLength(1);
  });
});
