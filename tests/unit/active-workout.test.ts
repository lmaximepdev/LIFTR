import { activeElapsedSeconds, pausedMsAt, workoutTotals } from '@/features/training/calc';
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

describe('échauffement séparé (retour n°19)', () => {
  it('ajoute des exercices d’échauffement, exclus des totaux et de l’avancement', () => {
    store().start({ title: 'Push' });
    store().addExercises([bench], 90, { warmup: true });
    store().addExercises([bench], 90);
    const [warm, main] = store().workout!.exercises;
    expect(warm.isWarmup).toBe(true);
    expect(warm.sets[0].setType).toBe('warmup');
    expect(main.isWarmup).toBe(false);
    store().updateSet(warm.id, warm.sets[0].id, { weightKg: 40, reps: 15 });
    store().toggleSetComplete(warm.id, warm.sets[0].id);
    store().addSet(warm.id);
    expect(store().workout!.exercises[0].sets[1].setType).toBe('warmup');
    const totals = workoutTotals(store().workout!);
    expect(totals).toMatchObject({ completedSets: 0, totalSets: 1, volumeKg: 0 });
  });

  it('déplace un exercice entre l’échauffement et la séance, et ne permute qu’à l’intérieur d’un bloc', () => {
    store().start({ title: 'Push' });
    store().addExercises([bench], 90);
    store().addExercises([bench], 90, { warmup: true });
    const [first, warm] = store().workout!.exercises;
    // Monter l’échauffement ne le fait pas passer devant un exercice de séance : pas d’autre échauffement au-dessus.
    store().moveExercise(warm.id, -1);
    expect(store().workout!.exercises.map((e) => e.id)).toEqual([first.id, warm.id]);
    store().setExerciseWarmup(first.id, true);
    expect(store().workout!.exercises[0].sets.every((s) => s.setType === 'warmup')).toBe(true);
    store().setExerciseWarmup(first.id, false);
    expect(store().workout!.exercises[0].sets.every((s) => s.setType === 'normal')).toBe(true);
  });

  it('envoie le drapeau is_warmup et des séries « warmup » au serveur', () => {
    store().start({ title: 'Push' });
    store().addExercises([bench], 90, { warmup: true });
    const warm = store().workout!.exercises[0];
    store().updateSet(warm.id, warm.sets[0].id, { reps: 15 });
    store().toggleSetComplete(warm.id, warm.sets[0].id);
    const payload = buildSaveWorkoutPayload(store().workout!, 'Séance');
    expect(payload.exercises[0]).toMatchObject({ is_warmup: true });
    expect(payload.exercises[0].sets[0].set_type).toBe('warmup');
  });
});

describe('pause de la séance (retour n°24)', () => {
  it('fige le chrono pendant la pause et exclut la pause de la durée envoyée', () => {
    const start = Date.parse('2026-12-02T10:00:00Z');
    store().start({ title: 'Push' });
    useActiveWorkout.setState((s) => ({ workout: { ...s.workout!, startedAt: new Date(start).toISOString(), pausedAt: new Date(start + 20 * 60_000).toISOString(), pausedMs: 5 * 60_000 } }));
    const w = store().workout!;
    // 30 min après le départ : 5 min de pause passée + 10 min de pause en cours ⇒ 15 min actives.
    expect(pausedMsAt(w, start + 30 * 60_000)).toBe(15 * 60_000);
    expect(activeElapsedSeconds(w, start + 30 * 60_000)).toBe(15 * 60);
    // En pause, le chrono n'avance pas.
    expect(activeElapsedSeconds(w, start + 40 * 60_000)).toBe(15 * 60);

    store().addExercises([bench], 90);
    const ex = store().workout!.exercises[0];
    store().updateSet(ex.id, ex.sets[0].id, { weightKg: 60, reps: 8 });
    store().toggleSetComplete(ex.id, ex.sets[0].id);
    const payload = buildSaveWorkoutPayload(store().workout!, 'Séance', new Date(start + 30 * 60_000));
    expect(payload.paused_seconds).toBe(15 * 60);
  });

  it('pause puis reprise cumulent le temps de pause et arrêtent le repos', () => {
    store().start({ title: 'Push' });
    useActiveWorkout.setState({ rest: { endsAt: Date.now() + 60_000, durationSeconds: 60, exerciseId: 'x' } as never });
    store().pause();
    expect(store().workout!.pausedAt).not.toBeNull();
    expect(store().rest).toBeNull();
    store().pause(); // sans effet si déjà en pause
    store().resume();
    expect(store().workout!.pausedAt).toBeNull();
    expect(store().workout!.pausedMs).toBeGreaterThanOrEqual(0);
  });
});
