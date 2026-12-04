import { defaultProgramTargets, expandToSetTargets, programExercisePayload, type DraftProgramExercise } from '@/features/training/editor-store';
import { durationInMinutes, formatTargetDuration, setTargetPayload, setTargetsOf, summarizeTargets, targetFields } from '@/features/training/program-targets';

const row = (over: Record<string, unknown> = {}) => ({
  target_sets: 3, target_reps_min: 8, target_reps_max: null, target_weight_kg: 80, target_duration_seconds: null, set_targets: null, ...over,
});

describe('cibles de programme (retours n°27 et 28)', () => {
  it('propose les champs selon le type de suivi', () => {
    expect(targetFields('duration')).toEqual({ reps: false, load: null, duration: true });
    expect(targetFields('reps_only')).toEqual({ reps: true, load: null, duration: false });
    expect(targetFields('weight_reps').load).toBe('load');
    expect(targetFields('weighted_bodyweight').load).toBe('extra');
    expect(durationInMinutes('cardio', 'duration')).toBe(true);
    expect(durationInMinutes('abs', 'duration')).toBe(false);
  });

  it('développe les séries identiques ou lit les séries détaillées', () => {
    expect(setTargetsOf(row())).toHaveLength(3);
    const detailed = setTargetsOf(row({ set_targets: [{ reps: 5, weight_kg: 100 }, { reps: 8, weight_kg: 85 }] }));
    expect(detailed).toEqual([
      { reps: 5, repsMax: null, weightKg: 100, durationSeconds: null },
      { reps: 8, repsMax: null, weightKg: 85, durationSeconds: null },
    ]);
  });

  it('résume 1 × 5 puis 3 × 8 et les durées', () => {
    const detailed = row({ set_targets: [{ reps: 5, weight_kg: 100 }, { reps: 8, weight_kg: 85 }, { reps: 8, weight_kg: 85 }, { reps: 8, weight_kg: 85 }] });
    expect(summarizeTargets(detailed, 'weight_reps', 'kg', false, 'reps')).toBe('1 × 5 reps · 100 kg, 3 × 8 reps · 85 kg');
    expect(summarizeTargets(row({ target_sets: 1, target_reps_min: null, target_weight_kg: null, target_duration_seconds: 600 }), 'duration', 'kg', true, 'reps')).toBe('1 × 10 min');
    expect(summarizeTargets(row({ target_reps_min: 12, target_weight_kg: 10 }), 'weighted_bodyweight', 'kg', false, 'reps')).toBe('3 × 12 reps · +10 kg');
    expect(summarizeTargets(row({ target_weight_kg: 50 }), 'reps_only', 'kg', false, 'reps')).toBe('3 × 8 reps');
    expect(formatTargetDuration(45, false)).toBe('45 s');
    expect(formatTargetDuration(90, true)).toBe('1,5 min');
  });

  it('n’envoie que les champs pertinents', () => {
    expect(setTargetPayload({ reps: 8, repsMax: 10, weightKg: 80, durationSeconds: 30 }, 'weight_reps')).toEqual({ reps: 8, reps_max: 10, weight_kg: 80 });
    expect(setTargetPayload({ reps: 8, repsMax: null, weightKg: 80, durationSeconds: 600 }, 'duration')).toEqual({ duration_seconds: 600 });
    expect(setTargetPayload({ reps: 15, repsMax: 15, weightKg: 20, durationSeconds: null }, 'reps_only')).toEqual({ reps: 15 });
  });
});


const draft = (over: Partial<DraftProgramExercise> = {}): DraftProgramExercise => ({
  key: 'k',
  exercise: { id: 'bench', name: 'Développé couché', trackingType: 'weight_reps', primaryMuscle: 'chest' },
  targetSets: 3, repsMin: 8, repsMax: null, repsRange: false, weightKg: 80, restSeconds: 90, instructions: '',
  ...over,
});

describe('envoi d’un exercice de programme', () => {
  it('séries identiques : seulement les champs utiles', () => {
    expect(programExercisePayload(draft())).toMatchObject({ target_sets: 3, set_targets: null, target_reps_min: 8, target_weight_kg: 80, target_duration_seconds: null });
    const rower = draft({ exercise: { id: 'rower', name: 'Rameur', trackingType: 'duration', primaryMuscle: 'cardio' }, targetSets: 1, durationSeconds: 600 });
    expect(programExercisePayload(rower)).toMatchObject({ target_sets: 1, target_reps_min: null, target_weight_kg: null, target_duration_seconds: 600 });
    const pushUps = draft({ exercise: { id: 'pu', name: 'Pompes', trackingType: 'reps_only', primaryMuscle: 'chest' }, weightKg: 20 });
    expect(programExercisePayload(pushUps).target_weight_kg).toBeNull();
  });

  it('séries détaillées : 1 × 5 puis 3 × 8', () => {
    const detailed = draft({
      perSet: true,
      setTargets: [
        { reps: 5, repsMax: null, weightKg: 100, durationSeconds: null },
        { reps: 8, repsMax: null, weightKg: 85, durationSeconds: null },
        { reps: 8, repsMax: null, weightKg: 85, durationSeconds: null },
        { reps: 8, repsMax: null, weightKg: 85, durationSeconds: null },
      ],
    });
    const payload = programExercisePayload(detailed);
    expect(payload.target_sets).toBe(4);
    expect(payload.set_targets).toEqual([{ reps: 5, weight_kg: 100 }, { reps: 8, weight_kg: 85 }, { reps: 8, weight_kg: 85 }, { reps: 8, weight_kg: 85 }]);
    expect(expandToSetTargets(draft({ targetSets: 2 }))).toEqual([
      { reps: 8, repsMax: null, weightKg: 80, durationSeconds: null },
      { reps: 8, repsMax: null, weightKg: 80, durationSeconds: null },
    ]);
  });

  it('valeurs par défaut selon le type d’exercice', () => {
    expect(defaultProgramTargets({ id: 'r', name: 'Rameur', trackingType: 'duration', primaryMuscle: 'cardio' }, true)).toEqual({ targetSets: 1, repsMin: null, durationSeconds: 300 });
    expect(defaultProgramTargets({ id: 'p', name: 'Gainage', trackingType: 'duration', primaryMuscle: 'abs' }, false)).toEqual({ targetSets: 3, repsMin: null, durationSeconds: 30 });
    expect(defaultProgramTargets({ id: 'b', name: 'Bench', trackingType: 'weight_reps', primaryMuscle: 'chest' }, false)).toEqual({ targetSets: 3, repsMin: 10, durationSeconds: null });
  });
});
