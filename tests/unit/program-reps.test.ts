/** Retour de test n°11 : nombre de répétitions unique par défaut, fourchette en option. */
import { isRepsRangeValid, repsPayload, useEditorStore } from '@/features/training/editor-store';

describe('répétitions des programmes', () => {
  it('valeur unique : aucun maximum envoyé au serveur', () => {
    expect(repsPayload({ repsMin: 8, repsMax: 12, repsRange: false })).toEqual({ target_reps_min: 8, target_reps_max: null });
  });

  it('fourchette : minimum et maximum envoyés', () => {
    expect(repsPayload({ repsMin: 8, repsMax: 12, repsRange: true })).toEqual({ target_reps_min: 8, target_reps_max: 12 });
  });

  it('refuse une fourchette inversée', () => {
    expect(isRepsRangeValid({ repsMin: 12, repsMax: 8, repsRange: true })).toBe(false);
    expect(isRepsRangeValid({ repsMin: 8, repsMax: null, repsRange: true })).toBe(true);
    expect(isRepsRangeValid({ repsMin: 12, repsMax: 8, repsRange: false })).toBe(true);
  });

  it('un exercice ajouté à un programme part sur 3 × 10, sans fourchette', () => {
    useEditorStore.getState().setProgramDays([{ weekday: 1, title: 'PUSH', notes: '', exercises: [] }]);
    useEditorStore.getState().addToProgramDay(1, [{ id: 'bench', name: 'Développé couché', trackingType: 'weight_reps', primaryMuscle: 'chest' }]);
    const [exercise] = useEditorStore.getState().programDays[0].exercises;
    expect(exercise).toMatchObject({ targetSets: 3, repsMin: 10, repsMax: null, repsRange: false });
  });
});
