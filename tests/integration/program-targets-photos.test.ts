import { randomUUID } from 'node:crypto';

import { createUser, deleteUser, exerciseId, follow, type TestUser } from './helpers';

/** JPEG minimal (marqueurs SOI/EOI). */
const fakeJpeg = () => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(256).fill(0), 0xff, 0xd9]);

describe('Programmes : durée et séries détaillées (retours n°27 et 28)', () => {
  let coach: TestUser;
  let student: TestUser;

  beforeAll(async () => {
    [coach, student] = await Promise.all([createUser('pcoach'), createUser('pstudent')]);
    await coach.client.from('coach_profiles').insert({ user_id: coach.id, specialties: ['strength'] });
    const { data: rel } = await student.client.rpc('request_coaching', { p_coach_id: coach.id });
    await coach.client.rpc('respond_coaching_request', { p_relationship_id: rel, p_accept: true });
  });
  afterAll(async () => {
    await Promise.all([coach, student].map(deleteUser));
  });

  it('enregistre 1 × 5 puis 3 × 8 avec des charges différentes, et une durée pour le rameur', async () => {
    const bench = await exerciseId(coach.client, 'barbell_bench_press');
    const rower = await exerciseId(coach.client, 'rowing_machine');
    const setTargets = [
      { reps: 5, weight_kg: 100 },
      { reps: 8, weight_kg: 85 },
      { reps: 8, weight_kg: 85 },
      { reps: 8, weight_kg: 85 },
    ];
    const { data: id, error } = await coach.client.rpc('save_program', {
      p_program: {
        name: 'Force',
        days: [{ weekday: 1, title: 'Haut', exercises: [
          { exercise_id: rower, target_sets: 1, target_duration_seconds: 600, is_warmup: true },
          { exercise_id: bench, target_sets: 99, set_targets: setTargets },
        ] }],
      },
    });
    expect(error).toBeNull();
    const { data: rows } = await coach.client.from('program_exercises')
      .select('position, target_sets, target_duration_seconds, set_targets, program_days!inner(program_id)')
      .eq('program_days.program_id', id).order('position');
    expect(rows?.[0]).toMatchObject({ target_sets: 1, target_duration_seconds: 600, set_targets: null });
    // Le nombre de séries est celui de la liste détaillée, quoi qu'envoie le client.
    expect(rows?.[1]).toMatchObject({ target_sets: 4, set_targets: setTargets });

    // Copie pour un élève : cibles conservées.
    const { data: copyId, error: assignError } = await coach.client.rpc('assign_program', { p_program_id: id, p_student_id: student.id });
    expect(assignError).toBeNull();
    const { data: copied } = await student.client.from('program_exercises')
      .select('position, target_duration_seconds, set_targets, program_days!inner(program_id)')
      .eq('program_days.program_id', copyId).order('position');
    expect(copied?.map((r) => [r.target_duration_seconds, r.set_targets])).toEqual([[600, null], [null, setTargets]]);
  });

  it('refuse des séries détaillées invalides', async () => {
    const bench = await exerciseId(coach.client, 'barbell_bench_press');
    const attempt = (sets: unknown) => coach.client.rpc('save_program', {
      p_program: { name: 'X', days: [{ weekday: 2, title: 'A', exercises: [{ exercise_id: bench, set_targets: sets }] }] },
    });
    expect((await attempt([{ reps: 0 }])).error).not.toBeNull();
    expect((await attempt([{ reps: '8' }])).error).not.toBeNull();
    expect((await attempt([{ reps: 8, reps_max: 6 }])).error).not.toBeNull();
    expect((await attempt([{ weight_kg: 5000 }])).error).not.toBeNull();
    expect((await attempt(new Array(21).fill({ reps: 5 }))).error).not.toBeNull();
    const bad = await coach.client.rpc('save_program', {
      p_program: { name: 'X', days: [{ weekday: 3, title: 'A', exercises: [{ exercise_id: bench, target_duration_seconds: 0 }] }] },
    });
    expect(bad.error).not.toBeNull();
  });
});

describe('Photos de bilan (retour n°30)', () => {
  let student: TestUser;
  let coach: TestUser;
  let stranger: TestUser;
  let checkinId: string;
  let relationshipId: string;
  const path = (owner: string, checkin: string) => `${owner}/${checkin}/${randomUUID()}.jpg`;

  beforeAll(async () => {
    [student, coach, stranger] = await Promise.all([createUser('phstudent'), createUser('phcoach'), createUser('phstranger')]);
    await coach.client.from('coach_profiles').insert({ user_id: coach.id, specialties: ['strength'] });
    const { data: rel } = await student.client.rpc('request_coaching', { p_coach_id: coach.id });
    relationshipId = rel;
    await coach.client.rpc('respond_coaching_request', { p_relationship_id: rel, p_accept: true });
    const { data } = await student.client.from('body_measurements')
      .insert({ user_id: student.id, measured_on: new Date().toISOString().slice(0, 10), waist_cm: 80 }).select('id').single();
    checkinId = data!.id;
  });
  afterAll(async () => {
    await Promise.all([student, coach, stranger].map(deleteUser));
  });

  it('dépôt réservé au propriétaire, pour son propre bilan, 4 photos au maximum', async () => {
    const own = path(student.id, checkinId);
    expect((await student.client.storage.from('checkin-photos').upload(own, fakeJpeg(), { contentType: 'image/jpeg' })).error).toBeNull();
    const row = await student.client.from('body_measurement_photos').insert({ measurement_id: checkinId, user_id: student.id, object_path: own });
    expect(row.error).toBeNull();

    // Dossier d'un autre utilisateur ou bilan d'un autre : refusé.
    expect((await stranger.client.storage.from('checkin-photos').upload(path(student.id, checkinId), fakeJpeg(), { contentType: 'image/jpeg' })).error).not.toBeNull();
    expect((await stranger.client.storage.from('checkin-photos').upload(path(stranger.id, checkinId), fakeJpeg(), { contentType: 'image/jpeg' })).error).not.toBeNull();
    // Ligne sans fichier réellement envoyé : refusée.
    const ghost = await student.client.from('body_measurement_photos').insert({ measurement_id: checkinId, user_id: student.id, object_path: path(student.id, checkinId) });
    expect(ghost.error?.message).toBe('media_not_found');
    // Type de fichier non image : refusé par le bucket.
    expect((await student.client.storage.from('checkin-photos').upload(`${student.id}/${checkinId}/${randomUUID()}.jpg`, fakeJpeg(), { contentType: 'application/pdf' })).error).not.toBeNull();

    for (let i = 0; i < 3; i += 1) {
      const p = path(student.id, checkinId);
      expect((await student.client.storage.from('checkin-photos').upload(p, fakeJpeg(), { contentType: 'image/jpeg' })).error).toBeNull();
      expect((await student.client.from('body_measurement_photos').insert({ measurement_id: checkinId, user_id: student.id, object_path: p })).error).toBeNull();
    }
    const fifth = await student.client.storage.from('checkin-photos').upload(path(student.id, checkinId), fakeJpeg(), { contentType: 'image/jpeg' });
    expect(fifth.error).not.toBeNull();
  });

  it('visibles par le coach seulement si l’élève partage ses bilans ; jamais par un abonné', async () => {
    // Même avec des mesures « publiques », un abonné ne voit pas les photos.
    await student.client.from('user_settings').update({ body_metrics_visibility: 'public' } as never).eq('user_id', student.id);
    await follow(stranger, student);
    const { data: photos } = await student.client.from('body_measurement_photos').select('object_path').eq('measurement_id', checkinId);
    const first = photos![0].object_path;
    expect((await stranger.client.from('body_measurement_photos').select('id').eq('measurement_id', checkinId)).data).toHaveLength(0);
    expect((await stranger.client.storage.from('checkin-photos').createSignedUrl(first, 60)).error).not.toBeNull();

    expect((await coach.client.from('body_measurement_photos').select('id').eq('measurement_id', checkinId)).data).toHaveLength(0);
    expect((await coach.client.storage.from('checkin-photos').createSignedUrl(first, 60)).error).not.toBeNull();

    await student.client.rpc('update_coaching_sharing', { p_relationship_id: relationshipId, p_share_workouts: true, p_share_records: true, p_share_body_metrics: true });
    expect((await coach.client.from('body_measurement_photos').select('id').eq('measurement_id', checkinId)).data).toHaveLength(4);
    const signed = await coach.client.storage.from('checkin-photos').createSignedUrl(first, 60);
    expect(signed.error).toBeNull();
    expect((await fetch(signed.data!.signedUrl)).status).toBe(200);
    // L'adresse publique ne donne rien.
    const { data: pub } = stranger.client.storage.from('checkin-photos').getPublicUrl(first);
    expect((await fetch(pub.publicUrl)).status).toBeGreaterThanOrEqual(400);

    // Le coach ne peut ni supprimer ni ajouter.
    expect((await coach.client.storage.from('checkin-photos').remove([first])).data ?? []).toHaveLength(0);
    expect((await coach.client.from('body_measurement_photos').delete().eq('object_path', first).select('id')).data ?? []).toHaveLength(0);

    // Fin du suivi : plus d'accès.
    await student.client.rpc('end_coaching', { p_relationship_id: relationshipId });
    expect((await coach.client.storage.from('checkin-photos').createSignedUrl(first, 60)).error).not.toBeNull();
  });

  it('le propriétaire supprime ses photos ; l’export RGPD les liste', async () => {
    const { data: exported } = await student.client.rpc('export_my_data');
    expect((exported as { body_measurement_photos: unknown[] }).body_measurement_photos).toHaveLength(4);
    const { data: photos } = await student.client.from('body_measurement_photos').select('object_path').eq('measurement_id', checkinId);
    const paths = photos!.map((p) => p.object_path);
    expect((await student.client.storage.from('checkin-photos').remove(paths)).error).toBeNull();
    expect((await student.client.from('body_measurement_photos').delete().eq('measurement_id', checkinId).select('id')).data).toHaveLength(4);
  });
});
