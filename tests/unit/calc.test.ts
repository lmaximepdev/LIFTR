import { KG_PER_LB, defaultWorkoutTitleKey, estimateOneRepMax, formatDuration, formatVolume, formatWeight, fromDisplayWeight, isLivePersonalRecord, isSetLoggable, isoWeekday, parseDecimal, parseInteger, toDisplayWeight, workoutTotals, workoutProgressPercent } from '@/features/training/calc';
import { niceDomain } from '@/components/charts/scale';

describe('conversions kg / lb', () => {
  it('convertit dans les deux sens sans dérive visible', () => {
    expect(toDisplayWeight(100, 'lb')).toBe(220.5);
    expect(fromDisplayWeight(225, 'lb')).toBeCloseTo(102.06, 2);
    // Aller-retour : 225 lb saisis → stockés en kg → réaffichés 225 lb.
    expect(toDisplayWeight(fromDisplayWeight(225, 'lb'), 'lb')).toBe(225);
    expect(KG_PER_LB).toBeCloseTo(0.4536, 4);
  });

  it('laisse les kg inchangés et gère les valeurs vides', () => {
    expect(toDisplayWeight(82.5, 'kg')).toBe(82.5);
    expect(toDisplayWeight(null, 'kg')).toBeNull();
    expect(fromDisplayWeight(undefined, 'kg')).toBeNull();
  });
});

describe('formatage', () => {
  it('formate les charges et durées', () => {
    expect(formatWeight(80, 'kg')).toBe('80 kg');
    expect(formatWeight(82.25, 'kg')).toBe('82.3 kg');
    expect(formatWeight(null, 'kg')).toBe('–');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('formate le volume sans espace fine insécable (absente des polices)', () => {
    const text = formatVolume(1150, 'kg', 'fr');
    expect(text).not.toMatch(/ /);
    expect(text.replace(/ /g, ' ')).toBe('1 150 kg');
    expect(formatVolume(12460, 'kg', 'fr').replace(/ /g, ' ')).toBe('12,5 t');
  });
});

describe('1RM estimé (Epley) — identique au calcul serveur', () => {
  it('calcule l’estimation pour 1 à 12 répétitions', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(85, 6)).toBe(102);
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(116.67, 2);
  });

  it('refuse d’estimer au-delà de 12 répétitions ou sans charge', () => {
    expect(estimateOneRepMax(60, 15)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
    expect(estimateOneRepMax(80, 0)).toBeNull();
  });
});

describe('séries et totaux', () => {
  const workout = {
    exercises: [
      {
        sets: [
          { setType: 'warmup' as const, weightKg: 40, reps: 10, completed: true },
          { setType: 'normal' as const, weightKg: 80, reps: 8, completed: true },
          { setType: 'normal' as const, weightKg: 85, reps: 6, completed: false },
        ],
      },
    ],
  };

  it('exclut l’échauffement du volume et ignore les séries non validées', () => {
    const totals = workoutTotals(workout as never);
    expect(totals).toEqual({ completedSets: 2, totalSets: 3, volumeKg: 640, reps: 18 });
  });

  it('valide les séries selon le type de suivi', () => {
    expect(isSetLoggable({ weightKg: 80, reps: 8, durationSeconds: null }, 'weight_reps')).toBe(true);
    expect(isSetLoggable({ weightKg: null, reps: 8, durationSeconds: null }, 'weight_reps')).toBe(false);
    expect(isSetLoggable({ weightKg: null, reps: 12, durationSeconds: null }, 'reps_only')).toBe(true);
    expect(isSetLoggable({ weightKg: null, reps: null, durationSeconds: 60 }, 'duration')).toBe(true);
    expect(isSetLoggable({ weightKg: null, reps: null, durationSeconds: 0 }, 'duration')).toBe(false);
  });
});

describe('détection de record en direct', () => {
  const bests = { maxWeightKg: 100, maxEstimated1rmKg: 110, maxReps: 12 };

  it('détecte une charge réelle supérieure', () => {
    expect(isLivePersonalRecord({ weightKg: 102.5, reps: 1, durationSeconds: null, setType: 'normal' }, 'weight_reps', bests)).toBe(true);
  });

  it('détecte un 1RM estimé supérieur sans battre la charge max', () => {
    expect(isLivePersonalRecord({ weightKg: 95, reps: 6, durationSeconds: null, setType: 'normal' }, 'weight_reps', bests)).toBe(true);
  });

  it('ignore l’échauffement et l’absence d’historique', () => {
    expect(isLivePersonalRecord({ weightKg: 200, reps: 5, durationSeconds: null, setType: 'warmup' }, 'weight_reps', bests)).toBe(false);
    expect(isLivePersonalRecord({ weightKg: 200, reps: 5, durationSeconds: null, setType: 'normal' }, 'weight_reps', undefined)).toBe(false);
  });
});

describe('utilitaires', () => {
  it('analyse les nombres saisis (virgule ou point)', () => {
    expect(parseDecimal('82,5')).toBe(82.5);
    expect(parseDecimal('abc')).toBeNull();
    expect(parseInteger('12 reps')).toBe(12);
    expect(parseInteger('')).toBeNull();
  });

  it('donne le jour ISO (lundi = 1, dimanche = 7)', () => {
    expect(isoWeekday(new Date('2026-11-30T12:00:00'))).toBe(1);
    expect(isoWeekday(new Date('2026-12-06T12:00:00'))).toBe(7);
  });

  it('choisit un titre selon le moment de la journée', () => {
    expect(defaultWorkoutTitleKey(new Date('2026-11-30T07:00:00'))).toBe('workout.titleMorning');
    expect(defaultWorkoutTitleKey(new Date('2026-11-30T20:00:00'))).toBe('workout.titleEvening');
  });

  it('calcule des graduations propres pour les graphiques', () => {
    expect(niceDomain([0, 1830], { zeroBased: true, ticks: 3 })).toEqual({ min: 0, max: 2000, ticks: [0, 1000, 2000] });
    expect(niceDomain([97, 112], { ticks: 4 }).ticks[0]).toBeLessThanOrEqual(97);
  });
});

describe('workoutProgressPercent (barre d’avancement, retour n°20)', () => {
  it('arrondit au pourcentage entier', () => {
    expect(workoutProgressPercent({ completedSets: 0, totalSets: 9 })).toBe(0);
    expect(workoutProgressPercent({ completedSets: 3, totalSets: 9 })).toBe(33);
    expect(workoutProgressPercent({ completedSets: 5, totalSets: 9 })).toBe(56);
    expect(workoutProgressPercent({ completedSets: 9, totalSets: 9 })).toBe(100);
  });
  it('vaut 0 sans série et ne dépasse jamais 100', () => {
    expect(workoutProgressPercent({ completedSets: 0, totalSets: 0 })).toBe(0);
    expect(workoutProgressPercent({ completedSets: 4, totalSets: 3 })).toBe(100);
  });
});
