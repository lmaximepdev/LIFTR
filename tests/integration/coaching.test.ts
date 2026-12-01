import { randomUUID } from 'node:crypto';

import { buildWorkout, createUser, deleteUser, exerciseId, fakeMp4, type TestUser } from './helpers';

describe('Coaching et vidéos privées', () => {
  let coach: TestUser;
  let student: TestUser;
  let stranger: TestUser;
  let otherCoach: TestUser;
  let relationshipId: string;
  let videoPath: string;
  let submissionId: string;

  beforeAll(async () => {
    coach = await createUser('coach');
    student = await createUser('student');
    stranger = await createUser('stranger');
    otherCoach = await createUser('coach2');
    const squat = await exerciseId(student.client, 'barbell_back_squat');
    await student.client.rpc('save_workout', {
      p_workout: buildWorkout([{ exercise_id: squat, sets: [{ weight_kg: 120, reps: 5, rpe: 8 } as never] }]),
    });
    // Séances privées vis-à-vis des autres utilisateurs.
    await student.client.from('user_settings').update({ workouts_visibility: 'private', records_visibility: 'private' }).eq('user_id', student.id);
  });

  afterAll(async () => {
    await Promise.all([coach, student, stranger, otherCoach].map(deleteUser));
  });

  it('active un profil coach (certification déclarée, jamais auto-vérifiée)', async () => {
    const { error } = await coach.client.from('coach_profiles').insert({
      user_id: coach.id, headline: 'Coach force & hypertrophie', specialties: ['strength', 'hypertrophy'], experience_years: 8,
    });
    expect(error).toBeNull();
    const { data: profile } = await coach.client.from('profiles').select('is_coach').eq('id', coach.id).single();
    expect(profile?.is_coach).toBe(true);

    const forged = await coach.client.from('coach_certifications').insert({ coach_id: coach.id, name: 'BPJEPS AF', verification_status: 'verified' });
    expect(forged.error).not.toBeNull();
    const cert = await coach.client.from('coach_certifications').insert({ coach_id: coach.id, name: 'BPJEPS AF', issuer: 'Ministère des Sports', year: 2019 }).select().single();
    expect(cert.data?.verification_status).toBe('unverified');
    const selfVerify = await coach.client.from('coach_certifications').update({ verification_status: 'verified' }).eq('id', cert.data!.id);
    expect(selfVerify.error).not.toBeNull();

    await otherCoach.client.from('coach_profiles').insert({ user_id: otherCoach.id, specialties: ['powerlifting'] });
  });

  it('refuse une spécialité inconnue', async () => {
    const { error } = await coach.client.from('coach_profiles').update({ specialties: ['magic'] }).eq('user_id', coach.id);
    expect(error).not.toBeNull();
  });

  it('la relation exige le consentement des deux parties', async () => {
    const { data, error } = await student.client.rpc('request_coaching', { p_coach_id: coach.id, p_message: 'Aide-moi sur mon squat' });
    expect(error).toBeNull();
    relationshipId = data;

    // Le coach n'a encore aucun accès.
    const before = await coach.client.from('workouts').select('id').eq('user_id', student.id);
    expect(before.data).toHaveLength(0);

    // Le demandeur ne peut pas accepter sa propre demande.
    const selfAccept = await student.client.rpc('respond_coaching_request', { p_relationship_id: relationshipId, p_accept: true });
    expect(selfAccept.error).not.toBeNull();
    // Aucun tiers ne peut l'accepter.
    const third = await stranger.client.rpc('respond_coaching_request', { p_relationship_id: relationshipId, p_accept: true });
    expect(third.error).not.toBeNull();

    const accept = await coach.client.rpc('respond_coaching_request', { p_relationship_id: relationshipId, p_accept: true });
    expect(accept.error).toBeNull();
    const { data: rel } = await student.client.from('coaching_relationships').select('status').eq('id', relationshipId).single();
    expect(rel?.status).toBe('active');
    const { data: cp } = await coach.client.from('coach_profiles').select('student_count').eq('user_id', coach.id).single();
    expect(cp?.student_count).toBe(1);
  });

  it("le coach voit les séances autorisées de l'élève, et plus rien si l'élève retire l'autorisation", async () => {
    const allowed = await coach.client.from('workouts').select('id').eq('user_id', student.id);
    expect(allowed.data!.length).toBe(1);
    // Le coach lit aussi le ressenti (RPE) de chaque série pour adapter la semaine suivante (retour n°13).
    const sets = await coach.client.from('workout_sets').select('rpe').eq('workout_id', allowed.data![0].id);
    expect(sets.data?.map((s) => Number(s.rpe))).toEqual([8]);
    const strangerView = await stranger.client.from('workouts').select('id').eq('user_id', student.id);
    expect(strangerView.data).toHaveLength(0);
    const strangerSets = await stranger.client.from('workout_sets').select('rpe').eq('workout_id', allowed.data![0].id);
    expect(strangerSets.data).toHaveLength(0);

    await student.client.rpc('update_coaching_sharing', {
      p_relationship_id: relationshipId, p_share_workouts: false, p_share_records: true, p_share_body_metrics: false,
    });
    const revoked = await coach.client.from('workouts').select('id').eq('user_id', student.id);
    expect(revoked.data).toHaveLength(0);
    const revokedSets = await coach.client.from('workout_sets').select('rpe').eq('workout_id', allowed.data![0].id);
    expect(revokedSets.data).toHaveLength(0);
    const records = await coach.client.from('personal_records').select('id').eq('user_id', student.id);
    expect(records.data!.length).toBeGreaterThan(0);
    await student.client.rpc('update_coaching_sharing', {
      p_relationship_id: relationshipId, p_share_workouts: true, p_share_records: true, p_share_body_metrics: false,
    });
  });

  it("seul l'élève modifie ses autorisations de partage", async () => {
    const { error } = await coach.client.rpc('update_coaching_sharing', {
      p_relationship_id: relationshipId, p_share_workouts: true, p_share_records: true, p_share_body_metrics: true,
    });
    expect(error).not.toBeNull();
  });

  it('attribue un programme personnalisé (copie) et notifie l’élève', async () => {
    const bench = await exerciseId(coach.client, 'barbell_bench_press');
    const { data: programId } = await coach.client.rpc('save_program', {
      p_program: { name: 'PPL 8 semaines', duration_weeks: 8, days: [
        { weekday: 1, title: 'PUSH', exercises: [{ exercise_id: bench, target_sets: 4, target_reps_min: 6, target_reps_max: 8, instructions: 'Descente en 3 secondes' }] },
        { weekday: 4, title: 'LEGS', exercises: [] },
      ] },
    });
    const refused = await coach.client.rpc('assign_program', { p_program_id: programId, p_student_id: stranger.id });
    expect(refused.error?.message).toBe('not_your_student');

    const { data: assignedId, error } = await coach.client.rpc('assign_program', { p_program_id: programId, p_student_id: student.id });
    expect(error).toBeNull();
    expect(assignedId).not.toBe(programId);
    const { data: program } = await student.client.from('training_programs')
      .select('name, status, assigned_to, program_days(weekday, title, program_exercises(target_sets, instructions))')
      .eq('id', assignedId).single();
    expect(program?.assigned_to).toBe(student.id);
    expect(program?.status).toBe('active');
    expect(program?.program_days).toHaveLength(2);
    // L'élève ne peut pas modifier le contenu du programme du coach.
    const edit = await student.client.from('training_programs').update({ name: 'hack' }).eq('id', assignedId).select();
    expect(edit.data ?? []).toHaveLength(0);
    const { data: notif } = await student.client.from('notifications').select('type').eq('type', 'program_assigned');
    expect(notif).toHaveLength(1);
  });

  it('le coach modifie le programme attribué : l’élève voit la nouvelle version et est notifié (retour n°6)', async () => {
    const squat = await exerciseId(coach.client, 'barbell_back_squat');
    const { data: templateId } = await coach.client.rpc('save_program', {
      p_program: { name: 'Force 4 semaines', duration_weeks: 4, days: [{ weekday: 2, title: 'SQUAT', exercises: [{ exercise_id: squat, target_sets: 5, target_reps_min: 5, target_reps_max: 5 }] }] },
    });
    const { data: assignedId, error: assignError } = await coach.client.rpc('assign_program', { p_program_id: templateId, p_student_id: student.id });
    expect(assignError).toBeNull();

    // Modification par le coach de la copie de l'élève (même éditeur que l'app).
    const { error } = await coach.client.rpc('save_program', {
      p_program: {
        id: assignedId, name: 'Force 4 semaines (ajusté)', duration_weeks: 4, status: 'active',
        days: [{ weekday: 2, title: 'SQUAT', exercises: [{ exercise_id: squat, target_sets: 4, target_reps_min: 3, target_reps_max: 3, instructions: 'Charge -5 %' }] }],
      },
    });
    expect(error).toBeNull();

    const { data: program } = await student.client.from('training_programs')
      .select('name, assigned_to, program_days(title, program_exercises(target_sets, target_reps_min, instructions))')
      .eq('id', assignedId).single();
    expect(program?.name).toBe('Force 4 semaines (ajusté)');
    expect(program?.assigned_to).toBe(student.id);
    expect(program?.program_days[0].program_exercises[0]).toMatchObject({ target_sets: 4, target_reps_min: 3, instructions: 'Charge -5 %' });
    const { data: notif } = await student.client.from('notifications').select('type, entity_id').eq('type', 'program_updated');
    expect(notif).toEqual([expect.objectContaining({ entity_id: assignedId })]);

    // L'élève ne peut toujours pas réécrire le programme de son coach.
    const hijack = await student.client.rpc('save_program', { p_program: { id: assignedId, name: 'hack', days: [] } });
    expect(hijack.error).not.toBeNull();
  });

  it("l'élève envoie une vidéo privée à son coach", async () => {
    submissionId = randomUUID();
    videoPath = `${student.id}/${submissionId}/video.mp4`;
    const upload = await student.client.storage.from('coach-videos').upload(videoPath, fakeMp4(), { contentType: 'video/mp4' });
    expect(upload.error).toBeNull();

    // Impossible d'uploader dans le dossier d'un autre utilisateur.
    const forged = await stranger.client.storage.from('coach-videos').upload(`${student.id}/x/evil.mp4`, fakeMp4(), { contentType: 'video/mp4' });
    expect(forged.error).not.toBeNull();
    // Types non autorisés refusés par le stockage.
    const badType = await student.client.storage.from('coach-videos').upload(`${student.id}/${submissionId}/doc.pdf`, fakeMp4(), { contentType: 'application/pdf' });
    expect(badType.error).not.toBeNull();

    const { data: mediaId, error: mediaError } = await student.client.rpc('register_media', {
      p_bucket: 'coach-videos', p_object_path: videoPath, p_kind: 'video', p_duration_ms: 8000, p_width: 720, p_height: 1280,
    });
    expect(mediaError).toBeNull();
    const { data: media } = await student.client.from('media_assets').select('size_bytes, mime_type').eq('id', mediaId).single();
    expect(Number(media?.size_bytes)).toBe(2048); // taille lue côté serveur
    expect(media?.mime_type).toBe('video/mp4');

    const { error } = await student.client.rpc('create_video_submission', {
      p_id: submissionId, p_relationship_id: relationshipId, p_media_id: mediaId, p_title: 'Squat 120 kg', p_note: 'Mon dos ?',
    });
    expect(error).toBeNull();
    const { data: notif } = await coach.client.from('notifications').select('type, entity_id').eq('type', 'video_submitted');
    expect(notif).toEqual([expect.objectContaining({ entity_id: submissionId })]);
  });

  it("refuse d'enregistrer le fichier d'un autre utilisateur comme média", async () => {
    const { error } = await stranger.client.rpc('register_media', { p_bucket: 'coach-videos', p_object_path: videoPath, p_kind: 'video' });
    expect(error).not.toBeNull();
  });

  it('le coach peut regarder la vidéo autorisée (URL signée temporaire)', async () => {
    const { data, error } = await coach.client.storage.from('coach-videos').createSignedUrl(videoPath, 60);
    expect(error).toBeNull();
    const res = await fetch(data!.signedUrl);
    expect(res.status).toBe(200);
    expect((await res.arrayBuffer()).byteLength).toBe(2048);
    const { data: sub } = await coach.client.from('video_submissions').select('title, status').eq('id', submissionId).single();
    expect(sub?.title).toBe('Squat 120 kg');
  });

  it("refuse l'accès à la vidéo à toute personne non autorisée", async () => {
    const signed = await stranger.client.storage.from('coach-videos').createSignedUrl(videoPath, 60);
    expect(signed.error).not.toBeNull();
    const download = await stranger.client.storage.from('coach-videos').download(videoPath);
    expect(download.error).not.toBeNull();
    const otherCoachTry = await otherCoach.client.storage.from('coach-videos').createSignedUrl(videoPath, 60);
    expect(otherCoachTry.error).not.toBeNull();
    const meta = await stranger.client.from('video_submissions').select('id').eq('id', submissionId);
    expect(meta.data).toHaveLength(0);
  });

  it("connaître l'URL ne suffit pas : le bucket est privé", async () => {
    const { data } = stranger.client.storage.from('coach-videos').getPublicUrl(videoPath);
    const res = await fetch(data.publicUrl);
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('commentaires horodatés du coach, regroupés en une notification', async () => {
    const comments = [
      { timestamp_ms: 4000, body: 'Attention à la position du dos' },
      { timestamp_ms: 8000, body: 'Bonne amplitude' },
      { timestamp_ms: 12000, body: 'Contrôle mieux la descente' },
    ];
    for (const c of comments) {
      const { error } = await coach.client.from('video_comments').insert({ submission_id: submissionId, author_id: coach.id, ...c });
      expect(error).toBeNull();
    }
    const { data } = await student.client.from('video_comments').select('timestamp_ms, body').eq('submission_id', submissionId).order('timestamp_ms');
    expect(data?.map((c) => c.timestamp_ms)).toEqual([4000, 8000, 12000]);
    const { data: notifs } = await student.client.from('notifications').select('data').eq('type', 'video_feedback');
    expect(notifs).toHaveLength(1);
    expect(notifs![0].data.count).toBe(3);

    const intruder = await stranger.client.from('video_comments').insert({ submission_id: submissionId, author_id: stranger.id, body: 'spam' });
    expect(intruder.error).not.toBeNull();
  });

  it('le coach valide ou demande une nouvelle vidéo', async () => {
    const { error } = await coach.client.rpc('review_video_submission', {
      p_submission_id: submissionId, p_status: 'needs_resubmission', p_summary: 'Refais-la de profil',
    });
    expect(error).toBeNull();
    const { data } = await student.client.from('video_submissions').select('status, coach_summary').eq('id', submissionId).single();
    expect(data).toEqual({ status: 'needs_resubmission', coach_summary: 'Refais-la de profil' });
    const strangerReview = await stranger.client.rpc('review_video_submission', { p_submission_id: submissionId, p_status: 'approved' });
    expect(strangerReview.error).not.toBeNull();
  });

  it("fin du suivi : le coach perd immédiatement l'accès aux données et à la vidéo", async () => {
    const { error } = await student.client.rpc('end_coaching', { p_relationship_id: relationshipId });
    expect(error).toBeNull();
    const signed = await coach.client.storage.from('coach-videos').createSignedUrl(videoPath, 60);
    expect(signed.error).not.toBeNull();
    const workouts = await coach.client.from('workouts').select('id').eq('user_id', student.id);
    expect(workouts.data).toHaveLength(0);
    const sub = await coach.client.from('video_submissions').select('id').eq('id', submissionId);
    expect(sub.data).toHaveLength(0);
  });

  it("l'élève supprime sa vidéo (base + fichier)", async () => {
    const { data, error } = await student.client.rpc('delete_video_submission', { p_submission_id: submissionId });
    expect(error).toBeNull();
    expect(data.paths).toEqual([videoPath]);
    const removal = await student.client.storage.from(data.bucket).remove(data.paths);
    expect(removal.error).toBeNull();
    const again = await student.client.storage.from('coach-videos').download(videoPath);
    expect(again.error).not.toBeNull();
  });
});
