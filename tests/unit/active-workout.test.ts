import { useActiveWorkout } from '@/features/training/active-workout-store';
import { buildSaveWorkoutPayload, countCompletedSets, hasIncompleteSets, resolveEndTime } from '@/features/training/payload';
import type { ActiveWorkout } from '@/features/training/types';

const bench = { id: 'bench-id', name: 'Développé couché', trackingType: 'weight_reps' as const, primaryMuscle: 'chest' as const };
const plank = { id: 'plank-id', name: 'Gainage', trackingType: 'duration' as const, primaryMuscle: 'abs' as const };

const store = () => useActiveWorkout.getState();
const workout = () => store().workout as ActiveWorkout;

beforeEach(() => {
  useActiveWorkout.setState({ workout: null, rest: null });
});

describe('séance en cours', () => {
  it('démarre une seule séance à la fois', () => {
    expect(store().start({ title: 'Push' })).toBe(true);
    expect(store().start({ title: 'Autre' })).toBe(false);
    expect(workout().title).toBe('Push');
  });

  it('ajoute des exercices avec une série vide et le repos par défaut', () => {
    store().start({ title: 'Push' });
    store().addExercises([bench, plank], 90);
    expect(workout().exercises).toHaveLength(2);
    expect(workout().exercises[0].sets).toHaveLength(1);
    expect(workout().exercises[0].restSeconds).toBe(90);
  });

  it('une nouvelle série reprend les valeurs de la précédente', () => {
    store().start({ title: 'Push' });
    store().addExercises([bench]);
    const ex = workout().exercises[0];
    store().updateSet(ex.id, ex.sets[0].id, { weightKg: 80, reps: 8 });
    store().addSet(ex.id);
    expect(workout().exercises[0].sets[1]).toMatchObject({ weightKg: 80, reps: 8, completed: false });
  });

  it('valider une série vide utilise la performance précédente', () => {
    store().start({ title: 'Push' });
    store().addExercises([bench]);
    const ex = workout().exercises[0];
    const ok = store().toggleSetComplete(ex.id, ex.sets[0].id, { weightKg: 75, reps: 10 });
    expect(ok).toBe(true);
    expect(workout().exercises[0].sets[0]).toMatchObject({ weightKg: 75, reps: 10, completed: true });
    expect(workout().exercises[0].sets[0].completedAt).not.toBeNull();
  });

  it('refuse de valider une série sans valeur exploitable', () => {
    store().start({ title: 'Push' });
    store().addExercises([bench]);
    const ex = workout().exercises[0];
    expect(store().toggleSetComplete(ex.id, ex.sets[0].id)).toBe(false);
    expect(workout().exercises[0].sets[0].completed).toBe(false);
  });

  it('dé-valide une série validée', () => {
    store().start({ title: 'Push' });
    store().addExercises([plank]);
    const ex = workout().exercises[0];
    store().updateSet(ex.id, ex.sets[0].id, { durationSeconds: 60 });
    store().toggleSetComplete(ex.id, ex.sets[0].id);
    store().toggleSetComplete(ex.id, ex.sets[0].id);
    expect(workout().exercises[0].sets[0].completed).toBe(false);
  });

  it('réordonne et retire les exercices', () => {
    store().start({ title: 'Push' });
    store().addExercises([bench, plank]);
    const [first, second] = workout().exercises;
    store().moveExercise(second.id, -1);
    expect(workout().exercises.map((e) => e.id)).toEqual([second.id, first.id]);
    store().removeExercise(first.id);
    expect(workout().exercises.map((e) => e.id)).toEqual([second.id]);
  });

  it('chronomètre de repos basé sur un horodatage de fin', () => {
    store().start({ title: 'Push' });
    const before = Date.now();
    store().startRest(90, 'x');
    expect(store().rest!.endsAt).toBeGreaterThanOrEqual(before + 90_000);
    store().adjustRest(15);
    expect(store().rest!.durationSeconds).toBe(105);
    store().adjustRest(-1000);
    expect(store().rest).toBeNull();
  });

  it('pré-remplit depuis un programme avec objectifs et consignes', () => {
    store().start({
      title: 'PUSH',
      programId: 'p1',
      plan: [{ exercise: bench, restSeconds: 150, instructions: 'Descente en 3 s', sets: [{ reps: 6, repsMax: 8, weightKg: 80 }, { reps: 6, repsMax: 8 }] }],
    });
    const ex = workout().exercises[0];
    expect(ex.instructions).toBe('Descente en 3 s');
    expect(ex.sets).toHaveLength(2);
    expect(ex.sets[0]).toMatchObject({ targetRepsMin: 6, targetRepsMax: 8, targetWeightKg: 80 });
  });
});

describe('construction de l’envoi au serveur', () => {
  it('n’envoie que les séries validées et ignore les exercices vides', () => {
    store().start({ title: '  ' });
    store().addExercises([bench, plank]);
    const [b] = workout().exercises;
    store().updateSet(b.id, b.sets[0].id, { weightKg: 80, reps: 8 });
    store().toggleSetComplete(b.id, b.sets[0].id);
    store().addSet(b.id);
    const payload = buildSaveWorkoutPayload(workout(), 'Séance');
    expect(payload.title).toBe('Séance');
    expect(payload.exercises).toHaveLength(1);
    expect(payload.exercises[0].sets).toHaveLength(1);
    expect(payload.exercises[0].sets[0]).toMatchObject({ weight_kg: 80, reps: 8, set_type: 'normal' });
    expect(countCompletedSets(workout())).toBe(1);
    expect(hasIncompleteSets(workout())).toBe(true);
  });

  it('une séance oubliée ouverte se termine à la dernière série (max 24 h)', () => {
    const start = new Date('2026-11-30T08:00:00Z');
    const w: ActiveWorkout = {
      id: 'w',
      title: 'x',
      notes: '',
      startedAt: start.toISOString(),
      timezone: 'Europe/Paris',
      templateId: null,
      programId: null,
      programDayId: null,
      exercises: [
        {
          id: 'e',
          exerciseId: 'bench',
          name: 'b',
          trackingType: 'weight_reps',
          primaryMuscle: 'chest',
          restSeconds: null,
          notes: '',
          instructions: null,
          sets: [{ id: 's', setType: 'normal', weightKg: 80, reps: 5, durationSeconds: null, rpe: null, completed: true, completedAt: '2026-11-30T09:10:00Z' }],
        },
      ],
    };
    const end = resolveEndTime(w, new Date('2026-12-02T10:00:00Z'));
    expect(end.toISOString()).toBe('2026-11-30T09:11:00.000Z');
    const normal = resolveEndTime(w, new Date('2026-11-30T09:30:00Z'));
    expect(normal.toISOString()).toBe('2026-11-30T09:30:00.000Z');
  });
});
