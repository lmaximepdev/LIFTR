import { randomUUID } from 'node:crypto';

import { buildWorkout, createUser, deleteUser, exerciseId, follow, type TestUser } from './helpers';

describe('Entraînement : séances, séries, records', () => {
  let alice: TestUser;
  let bob: TestUser;
  let carol: TestUser;
  let bench: string;
  let squat: string;
  let plank: string;

  beforeAll(async () => {
    alice = await createUser('alice');
    bob = await createUser('bob');
    carol = await createUser('carol');
    bench = await exerciseId(alice.client, 'barbell_bench_press');
    squat = await exerciseId(alice.client, 'barbell_back_squat');
    plank = await exerciseId(alice.client, 'plank');
  });

  afterAll(async () => {
    await Promise.all([alice, bob, carol].map(deleteUser));
  });

  it('expose la bibliothèque d’exercices avec traductions', async () => {
    const { data, error } = await alice.client
      .from('exercises')
      .select('slug, name, translations, primary_muscle, instructions')
      .is('owner_id', null);
    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThanOrEqual(80);
    const benchRow = data!.find((e) => e.slug === 'barbell_bench_press')!;
    expect(benchRow.translations.fr.name).toBe('Développé couché à la barre');
    expect(benchRow.instructions.length).toBeGreaterThanOrEqual(3);
  });

  it('crée une séance complète et calcule les totaux côté serveur', async () => {
    const workout = buildWorkout([
      { exercise_id: bench, sets: [
        { weight_kg: 40, reps: 10, set_type: 'warmup' },
        { weight_kg: 80, reps: 8 },
        { weight_kg: 85, reps: 6 },
      ] },
      { exercise_id: squat, sets: [{ weight_kg: 100, reps: 5 }, { weight_kg: 100, reps: 5 }] },
      { exercise_id: plank, sets: [{ duration_seconds: 60 }] },
    ], { started_at: new Date(Date.now() - 3 * 86400000).toISOString() });

    const { data, error } = await alice.client.rpc('save_workout', { p_workout: workout });
    expect(error).toBeNull();
    expect(data.workout_id).toBe(workout.id);
    // Première séance : records de référence, pas de « nouveau record » célébré.
    expect(data.new_records).toEqual([]);

    const { data: saved } = await alice.client.from('workouts').select('*').eq('id', workout.id).single();
    // Volume hors échauffement : 80*8 + 85*6 + 100*5*2 = 640 + 510 + 1000
    expect(Number(saved.total_volume_kg)).toBe(2150);
    expect(saved.total_sets).toBe(6);
    expect(saved.exercise_count).toBe(3);
    expect(saved.duration_seconds).toBe(55 * 60);
    expect(saved.muscle_groups.sort()).toEqual(['abs', 'chest', 'quadriceps']);

    const { data: profile } = await alice.client.from('profiles').select('workouts_count').eq('id', alice.id).single();
    expect(profile?.workouts_count).toBe(1);
  });

  it("est idempotent : rejouer le même envoi (synchronisation hors-ligne) ne crée aucun doublon", async () => {
    const workout = buildWorkout([{ exercise_id: squat, sets: [{ weight_kg: 60, reps: 10 }] }],
      { started_at: new Date(Date.now() - 2.5 * 86400000).toISOString() });
    const first = await alice.client.rpc('save_workout', { p_workout: workout });
    const second = await alice.client.rpc('save_workout', { p_workout: workout });
    expect(first.error).toBeNull();
    expect(second.error).toBeNull();
    const { count } = await alice.client.from('workouts').select('id', { count: 'exact', head: true }).eq('id', workout.id);
    expect(count).toBe(1);
    const { count: setCount } = await alice.client.from('workout_sets').select('id', { count: 'exact', head: true }).eq('workout_id', workout.id);
    expect(setCount).toBe(1);
  });

  it('détecte un nouveau record (charge réelle et 1RM estimé distincts)', async () => {
    const workout = buildWorkout([{ exercise_id: bench, sets: [{ weight_kg: 90, reps: 3 }] }],
      { started_at: new Date(Date.now() - 2 * 86400000).toISOString() });
    const { data, error } = await alice.client.rpc('save_workout', { p_workout: workout });
    expect(error).toBeNull();
    const types = data.new_records.map((r: { record_type: string }) => r.record_type).sort();
    // 90 kg > 85 kg : record de charge réelle. 1RM estimé : 90*(1+3/30)=99 > 85*(1+6/30)=102 ? Non → pas de record e1RM.
    expect(types).toEqual(['max_weight']);
    const maxWeight = data.new_records.find((r: { record_type: string }) => r.record_type === 'max_weight');
    expect(Number(maxWeight.value)).toBe(90);
    expect(Number(maxWeight.previous_value)).toBe(85);

    const { data: current } = await alice.client
      .from('personal_records')
      .select('record_type, value')
      .eq('user_id', alice.id).eq('exercise_id', bench).eq('is_current', true);
    const byType = Object.fromEntries(current!.map((r) => [r.record_type, Number(r.value)]));
    expect(byType.max_weight).toBe(90);
    expect(byType.estimated_1rm).toBe(102); // 85 × (1 + 6/30)
    expect(byType.max_set_volume).toBe(640); // 80 × 8
  });

  it('enregistre le ressenti (RPE) de 0 à 10 sur chaque série (retour n°13)', async () => {
    const user = await createUser('rpe');
    const bench = await exerciseId(user.client, 'barbell_bench_press');
    const ok = buildWorkout([{ exercise_id: bench, sets: [{ weight_kg: 40, reps: 10, rpe: 0 } as never, { weight_kg: 80, reps: 8, rpe: 8.5 } as never] }]);
    const { error } = await user.client.rpc('save_workout', { p_workout: ok });
    expect(error).toBeNull();
    const { data: sets } = await user.client.from('workout_sets').select('rpe').eq('workout_id', ok.id).order('position');
    expect(sets?.map((s) => Number(s.rpe))).toEqual([0, 8.5]);
    const invalid = buildWorkout([{ exercise_id: bench, sets: [{ weight_kg: 80, reps: 8, rpe: 11 } as never] }]);
    const refused = await user.client.rpc('save_workout', { p_workout: invalid });
    expect(refused.error).not.toBeNull();
    await deleteUser(user);
  });

  it('échauffement séparé : ni volume, ni records, ni totaux ; conservé dans routines et programmes (retour n°19)', async () => {
    const user = await createUser('warmup');
    const bench = await exerciseId(user.client, 'barbell_bench_press');
    const row = await exerciseId(user.client, 'barbell_row');
    const workout = buildWorkout([
      { exercise_id: row, sets: [{ weight_kg: 140, reps: 5 }, { weight_kg: 140, reps: 5 }] },
      { exercise_id: bench, sets: [{ weight_kg: 60, reps: 8 }] },
    ]);
    (workout.exercises[0] as Record<string, unknown>).is_warmup = true;
    const { error } = await user.client.rpc('save_workout', { p_workout: workout });
    expect(error).toBeNull();

    const { data: saved } = await user.client.from('workouts')
      .select('total_volume_kg, total_sets, total_reps, exercise_count, muscle_groups').eq('id', workout.id).single();
    expect(Number(saved?.total_volume_kg)).toBe(480);
    expect(saved?.total_sets).toBe(1);
    expect(saved?.total_reps).toBe(8);
    expect(saved?.exercise_count).toBe(1);
    expect(saved?.muscle_groups).toEqual(['chest']);
    const { data: warm } = await user.client.from('workout_exercises').select('is_warmup, workout_sets(set_type)').eq('workout_id', workout.id).eq('exercise_id', row).single();
    expect(warm?.is_warmup).toBe(true);
    expect((warm?.workout_sets as { set_type: string }[]).map((x) => x.set_type)).toEqual(['warmup', 'warmup']);
    const { data: records } = await user.client.from('personal_records').select('exercise_id').eq('user_id', user.id).eq('exercise_id', row);
    expect(records).toHaveLength(0);

    const { data: templateId, error: tErr } = await user.client.rpc('save_template', {
      p_template: { name: 'Haut du corps', exercises: [{ exercise_id: row, rest_seconds: 60, is_warmup: true, sets: [] }, { exercise_id: bench, rest_seconds: 120, sets: [] }] },
    });
    expect(tErr).toBeNull();
    const { data: tEx } = await user.client.from('template_exercises').select('position, is_warmup').eq('template_id', templateId).order('position');
    expect(tEx?.map((x) => x.is_warmup)).toEqual([true, false]);

    const { data: programId, error: pErr } = await user.client.rpc('save_program', {
      p_program: { name: 'Avec échauffement', days: [{ weekday: 1, title: 'A', exercises: [{ exercise_id: row, target_sets: 2, is_warmup: true }, { exercise_id: bench, target_sets: 3 }] }] },
    });
    expect(pErr).toBeNull();
    const { data: pEx } = await user.client.from('program_exercises').select('position, is_warmup, program_days!inner(program_id)').eq('program_days.program_id', programId).order('position');
    expect(pEx?.map((x) => x.is_warmup)).toEqual([true, false]);
    await deleteUser(user);
  });

  it('pause : le temps en pause est exclu de la durée, borné par le serveur (retour n°24)', async () => {
    const user = await createUser('pause');
    const bench = await exerciseId(user.client, 'barbell_bench_press');
    const workout = { ...buildWorkout([{ exercise_id: bench, sets: [{ weight_kg: 50, reps: 10 }] }]), paused_seconds: 600 };
    expect((await user.client.rpc('save_workout', { p_workout: workout })).error).toBeNull();
    const first = await user.client.from('workouts').select('duration_seconds, paused_seconds').eq('id', workout.id).single();
    expect(first.data).toEqual({ duration_seconds: 55 * 60 - 600, paused_seconds: 600 });
    // Renvoi avec une pause absurde : bornée à la durée totale (durée enregistrée = 0, jamais négative).
    expect((await user.client.rpc('save_workout', { p_workout: { ...workout, paused_seconds: 999999 } })).error).toBeNull();
    const clamped = await user.client.from('workouts').select('duration_seconds, paused_seconds').eq('id', workout.id).single();
    expect(clamped.data).toEqual({ duration_seconds: 0, paused_seconds: 55 * 60 });
    // Directement par l'API : la contrainte refuse une pause plus longue que la séance.
    const forged = await user.client.from('workouts').update({ paused_seconds: 99999 } as never).eq('id', workout.id).select('id');
    expect(forged.error).not.toBeNull();
    await deleteUser(user);
  });

  it('recalcule les records après suppression de la séance du record', async () => {
    const workout = buildWorkout([{ exercise_id: bench, sets: [{ weight_kg: 100, reps: 1 }] }],
      { started_at: new Date(Date.now() - 1.5 * 86400000).toISOString() });
    await alice.client.rpc('save_workout', { p_workout: workout });
    let { data: current } = await alice.client.from('personal_records').select('value')
      .eq('user_id', alice.id).eq('exercise_id', bench).eq('record_type', 'max_weight').eq('is_current', true).single();
    expect(Number(current!.value)).toBe(100);

    const { error } = await alice.client.from('workouts').delete().eq('id', workout.id);
    expect(error).toBeNull();
    ({ data: current } = await alice.client.from('personal_records').select('value')
      .eq('user_id', alice.id).eq('exercise_id', bench).eq('record_type', 'max_weight').eq('is_current', true).single());
    expect(Number(current!.value)).toBe(90);
  });

  it('modifie une séance existante (remplacement complet du contenu)', async () => {
    const workout = buildWorkout([{ exercise_id: squat, sets: [{ weight_kg: 50, reps: 10 }] }],
      { started_at: new Date(Date.now() - 1.2 * 86400000).toISOString() });
    await alice.client.rpc('save_workout', { p_workout: workout });
    workout.title = 'Legs (modifiée)';
    workout.exercises[0].sets.push({ id: randomUUID(), set_type: 'normal', completed_at: workout.ended_at, weight_kg: 60, reps: 8 } as never);
    const { error } = await alice.client.rpc('save_workout', { p_workout: workout });
    expect(error).toBeNull();
    const { data } = await alice.client.from('workouts').select('title, total_sets, total_volume_kg').eq('id', workout.id).single();
    expect(data?.title).toBe('Legs (modifiée)');
    expect(data?.total_sets).toBe(2);
    expect(Number(data?.total_volume_kg)).toBe(980);
  });

  it("interdit d'écraser la séance d'un autre utilisateur", async () => {
    const workout = buildWorkout([{ exercise_id: squat, sets: [{ weight_kg: 50, reps: 10 }] }]);
    await alice.client.rpc('save_workout', { p_workout: workout });
    const { error } = await bob.client.rpc('save_workout', { p_workout: { ...workout, title: 'pwned' } });
    expect(error).not.toBeNull();
    const { data } = await alice.client.from('workouts').select('title').eq('id', workout.id).single();
    expect(data?.title).toBe('Push');
  });

  it("interdit de modifier directement les totaux d'une séance", async () => {
    const { data: w } = await alice.client.from('workouts').select('id').limit(1).single();
    const { error } = await alice.client.from('workouts').update({ total_volume_kg: 999999 }).eq('id', w!.id);
    expect(error).not.toBeNull();
  });

  it('respecte la visibilité des séances : abonnés uniquement par défaut', async () => {
    // Bob n'est pas abonné : aucune séance visible.
    let res = await bob.client.from('workouts').select('id').eq('user_id', alice.id);
    expect(res.data).toHaveLength(0);
    await follow(bob, alice);
    res = await bob.client.from('workouts').select('id').eq('user_id', alice.id);
    expect(res.data!.length).toBeGreaterThan(0);
    // Les séries suivent la même règle.
    const sets = await bob.client.from('workout_sets').select('id').eq('user_id', alice.id);
    expect(sets.data!.length).toBeGreaterThan(0);
    // Carol (non abonnée) ne voit toujours rien.
    const carolRes = await carol.client.from('workout_sets').select('id').eq('user_id', alice.id);
    expect(carolRes.data).toHaveLength(0);
  });

  it('respecte le réglage « séances privées »', async () => {
    await alice.client.from('user_settings').update({ workouts_visibility: 'private' }).eq('user_id', alice.id);
    const res = await bob.client.from('workouts').select('id').eq('user_id', alice.id);
    expect(res.data).toHaveLength(0);
    await alice.client.from('user_settings').update({ workouts_visibility: 'followers' }).eq('user_id', alice.id);
  });

  it('respecte la visibilité des records', async () => {
    const visible = await bob.client.from('personal_records').select('id').eq('user_id', alice.id);
    expect(visible.data!.length).toBeGreaterThan(0);
    const hidden = await carol.client.from('personal_records').select('id').eq('user_id', alice.id);
    expect(hidden.data).toHaveLength(0);
  });

  it('retourne les dernières performances par exercice', async () => {
    const { data, error } = await alice.client.rpc('get_last_performance', { p_exercise_ids: [bench, squat] });
    expect(error).toBeNull();
    const benchLast = data.find((r: { exercise_id: string }) => r.exercise_id === bench);
    expect(benchLast.sets[0].weight_kg).toBe(90);
  });

  it('agrège la progression d’un exercice par séance', async () => {
    const { data, error } = await alice.client.rpc('get_exercise_progress', { p_exercise_id: bench });
    expect(error).toBeNull();
    expect(data).toHaveLength(2);
    expect(Number(data[1].max_weight_kg)).toBe(90);
    expect(Number(data[0].best_e1rm_kg)).toBe(102);
  });

  it('calcule les statistiques hebdomadaires dans le fuseau de l’utilisateur', async () => {
    const { data, error } = await alice.client.rpc('get_training_stats', { p_weeks: 4, p_timezone: 'Europe/Paris' });
    expect(error).toBeNull();
    expect(data.weeks).toHaveLength(4);
    expect(data.totals.workouts).toBeGreaterThanOrEqual(4);
    expect(data.muscles.length).toBeGreaterThan(0);
  });

  it('gère les exercices personnalisés (privés au créateur dans la bibliothèque)', async () => {
    const { data, error } = await alice.client.from('exercises').insert({
      owner_id: alice.id, name: 'Développé Larsen', primary_muscle: 'chest', equipment: 'barbell', tracking_type: 'weight_reps',
    }).select().single();
    expect(error).toBeNull();
    // Impossible de créer un exercice « système » (slug) ou pour quelqu'un d'autre.
    const forged = await bob.client.from('exercises').insert({
      owner_id: alice.id, name: 'Fake', primary_muscle: 'chest', equipment: 'barbell',
    });
    expect(forged.error).not.toBeNull();
    const del = await bob.client.from('exercises').delete().eq('id', data!.id).select();
    expect(del.data ?? []).toHaveLength(0);
  });

  it('enregistre une routine et un programme personnels', async () => {
    const template = await alice.client.rpc('save_template', {
      p_template: { name: 'Push A', exercises: [{ exercise_id: bench, rest_seconds: 150, sets: [{ type: 'normal', reps: 8, weight_kg: 80 }] }] },
    });
    expect(template.error).toBeNull();
    const { data: tex } = await alice.client.from('template_exercises').select('*').eq('template_id', template.data);
    expect(tex).toHaveLength(1);
    expect(await bob.client.from('workout_templates').select('id').eq('id', template.data)).toMatchObject({ data: [] });

    const program = await alice.client.rpc('save_program', {
      p_program: {
        name: 'PPL', duration_weeks: 8, status: 'active',
        days: [
          { weekday: 1, title: 'PUSH', exercises: [{ exercise_id: bench, target_sets: 4, target_reps_min: 6, target_reps_max: 8 }] },
          { weekday: 2, title: 'PULL', exercises: [] },
          { weekday: 4, title: 'LEGS', exercises: [{ exercise_id: squat, target_sets: 5, target_reps_min: 5, target_reps_max: 5 }] },
        ],
      },
    });
    expect(program.error).toBeNull();
    const { data: days } = await alice.client.from('program_days').select('weekday, title').eq('program_id', program.data).order('weekday');
    expect(days?.map((d) => d.weekday)).toEqual([1, 2, 4]);
  });
});
