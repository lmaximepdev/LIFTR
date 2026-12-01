/** Retour de test n°13 : ressenti de l'effort (RPE 0–10) après chaque série. */
import { useActiveWorkout } from '@/features/training/active-workout-store';
import { buildSaveWorkoutPayload } from '@/features/training/payload';
import { describeRpe, formatRpe, rpeTone, useRpePrompt } from '@/features/training/rpe';
import type { ActiveWorkout } from '@/features/training/types';

describe('RPE', () => {
  it('explique chaque note avec les répétitions en réserve', () => {
    expect(describeRpe(10)).toEqual({ key: 'rpe.max' });
    expect(describeRpe(8)).toEqual({ key: 'rpe.reserve', count: 2 });
    expect(describeRpe(6)).toEqual({ key: 'rpe.reserve', count: 4 });
    expect(describeRpe(5)).toEqual({ key: 'rpe.moderate' });
    expect(describeRpe(2)).toEqual({ key: 'rpe.easy' });
    expect(describeRpe(0)).toEqual({ key: 'rpe.none' });
  });

  it('affichage compact et niveau de couleur', () => {
    expect(formatRpe(8)).toBe('8');
    expect(formatRpe('7.5')).toBe('7.5');
    expect(formatRpe(0)).toBe('0');
    expect(formatRpe(null)).toBeNull();
    expect(rpeTone(5)).toBe('success');
    expect(rpeTone(8)).toBe('warning');
    expect(rpeTone(10)).toBe('danger');
  });

  it('la note est enregistrée sur la série et envoyée au serveur', () => {
    useActiveWorkout.setState({ workout: null, rest: null });
    useActiveWorkout.getState().start({ title: 'Push' });
    useActiveWorkout.getState().addExercises([{ id: 'bench', name: 'Développé couché', trackingType: 'weight_reps', primaryMuscle: 'chest' }]);
    const exercise = (useActiveWorkout.getState().workout as ActiveWorkout).exercises[0];
    const set = exercise.sets[0];
    useActiveWorkout.getState().toggleSetComplete(exercise.id, set.id, { weightKg: 80, reps: 8 });

    useRpePrompt.getState().open({ exerciseId: exercise.id, setId: set.id, exerciseName: 'Développé couché', setLabel: '1', current: null });
    expect(useRpePrompt.getState().target?.setId).toBe(set.id);
    useActiveWorkout.getState().updateSet(exercise.id, set.id, { rpe: 8 });
    useRpePrompt.getState().close();
    expect(useRpePrompt.getState().target).toBeNull();

    const payload = buildSaveWorkoutPayload(useActiveWorkout.getState().workout as ActiveWorkout, 'Séance');
    expect(payload.exercises[0].sets[0]).toMatchObject({ weight_kg: 80, reps: 8, rpe: 8 });
  });
});
