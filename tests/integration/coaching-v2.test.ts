import { randomUUID } from 'node:crypto';

import { buildWorkout, createUser, deleteUser, exerciseId, type TestUser } from './helpers';

/** Coaching v2 : arrêter d'être coach, relations dans les deux sens, programmes par élève, bilans (retours n°14 à 17). */
describe('Coaching v2', () => {
  let alice: TestUser; // coach
  let bob: TestUser; // coach aussi, élève d'Alice
  let carol: TestUser; // sportive, élève d'Alice
  let stranger: TestUser;

  const link = async (coach: TestUser, student: TestUser, by: 'coach' | 'student') => {
    const res = by === 'coach'
      ? await coach.client.rpc('invite_student', { p_student_id: student.id })
      : await student.client.rpc('request_coaching', { p_coach_id: coach.id });
    expect(res.error).toBeNull();
    const accept = await (by === 'coach' ? student : coach).client.rpc('respond_coaching_request', { p_relationship_id: res.data, p_accept: true });
    expect(accept.error).toBeNull();
    return res.data as string;
  };

  beforeAll(async () => {
    [alice, bob, carol, stranger] = await Promise.all([createUser('alice'), createUser('bob'), createUser('carol'), createUser('stranger')]);
    for (const coach of [alice, bob]) {
      const { error } = await coach.client.from('coach_profiles').insert({ user_id: coach.id, specialties: ['strength'] });
      expect(error).toBeNull();
    }
  });

  afterAll(async () => {
    await Promise.all([alice, bob, carol, stranger].map(deleteUser));
  });

  it('un coach peut devenir élève d’un autre coach, et la relation inverse peut exister en même temps (retour n°15)', async () => {
    await link(alice, bob, 'coach'); // Alice invite Bob (coach) comme élève
    await link(bob, alice, 'student'); // Alice demande à Bob de la coacher
    const { data: rels } = await alice.client.from('coaching_relationships').select('coach_id, student_id, status').eq('status', 'active');
    const pairs = (rels ?? []).map((r) => `${r.coach_id === alice.id ? 'alice' : 'bob'}>${r.student_id === alice.id ? 'alice' : 'bob'}`).sort();
    expect(pairs).toEqual(['alice>bob', 'bob>alice']);

    const { data: profile } = await alice.client.rpc('get_profile', { p_username: bob.username });
    expect(profile.coaching_links.as_coach.status).toBe('active');
    expect(profile.coaching_links.as_student.status).toBe('active');
    const { data: none } = await alice.client.rpc('get_profile', { p_username: stranger.username });
    expect(none.coaching_links).toEqual({ as_coach: null, as_student: null });
  });

  it('le coach crée un programme directement pour un élève, sans modèle dans ses propres programmes (retour n°17)', async () => {
    await link(alice, carol, 'student');
    const bench = await exerciseId(alice.client, 'barbell_bench_press');
    const program = { name: 'Programme de Carol', duration_weeks: 6, days: [{ weekday: 1, title: 'Haut du corps', exercises: [{ exercise_id: bench, target_sets: 4, target_reps_min: 8, target_reps_max: 8 }] }] };

    const refused = await alice.client.rpc('create_program_for_student', { p_student_id: stranger.id, p_program: program });
    expect(refused.error?.message).toBe('not_your_student');

    const { data: id, error } = await alice.client.rpc('create_program_for_student', { p_student_id: carol.id, p_program: program });
    expect(error).toBeNull();
    const { data: seen } = await carol.client.from('training_programs').select('name, status, assigned_to, owner_id, source_program_id').eq('id', id).single();
    expect(seen).toMatchObject({ name: 'Programme de Carol', status: 'active', assigned_to: carol.id, owner_id: alice.id, source_program_id: null });
    const { data: notif } = await carol.client.from('notifications').select('type').eq('entity_id', id);
    expect(notif?.map((n) => n.type)).toEqual(['program_assigned']);

    // Aucun modèle non attribué n'a été créé chez le coach.
    const { data: own } = await alice.client.from('training_programs').select('id').eq('owner_id', alice.id).is('assigned_to', null);
    expect(own).toHaveLength(0);

    // Réutiliser l'identifiant d'un programme existant est refusé (pas de détournement).
    const hijack = await alice.client.rpc('create_program_for_student', { p_student_id: carol.id, p_program: { ...program, id } });
    expect(hijack.error?.message).toBe('invalid_payload');

    // Le coach le supprime : seul ce programme disparaît.
    const del = await alice.client.from('training_programs').delete().eq('id', id).select('id');
    expect(del.data).toHaveLength(1);
    const { data: gone } = await carol.client.from('training_programs').select('id').eq('id', id);
    expect(gone).toHaveLength(0);
  });

  it('bilans : mensurations complètes, visibles par le coach seulement si l’élève les partage (retour n°16)', async () => {
    const day = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
    const ins = await carol.client.from('body_measurements').insert([
      { user_id: carol.id, measured_on: day(14), bodyweight_kg: 64.5, waist_cm: 72, arm_cm: 29.5, notes: 'Début' },
      { user_id: carol.id, measured_on: day(0), bodyweight_kg: 63.2, waist_cm: 70.5, arm_cm: 30 },
    ]);
    expect(ins.error).toBeNull();
    const empty = await carol.client.from('body_measurements').insert({ user_id: carol.id, measured_on: day(3) });
    expect(empty.error).not.toBeNull();
    const absurd = await carol.client.from('body_measurements').insert({ user_id: carol.id, measured_on: day(4), waist_cm: 400 });
    expect(absurd.error).not.toBeNull();

    const hidden = await alice.client.from('body_measurements').select('waist_cm').eq('user_id', carol.id);
    expect(hidden.data).toHaveLength(0);
    const { data: rel } = await carol.client.from('coaching_relationships').select('id').eq('coach_id', alice.id).eq('status', 'active').single();
    await carol.client.rpc('update_coaching_sharing', { p_relationship_id: rel!.id, p_share_workouts: true, p_share_records: true, p_share_body_metrics: true });
    const shared = await alice.client.from('body_measurements').select('measured_on, waist_cm').eq('user_id', carol.id).order('measured_on');
    expect(shared.data?.map((m) => Number(m.waist_cm))).toEqual([72, 70.5]);
    expect((await stranger.client.from('body_measurements').select('id').eq('user_id', carol.id)).data).toHaveLength(0);

    // Le coach ne peut ni écrire ni modifier les bilans de l'élève.
    const forged = await alice.client.from('body_measurements').insert({ user_id: carol.id, measured_on: day(1), waist_cm: 60 });
    expect(forged.error).not.toBeNull();
    const edit = await alice.client.from('body_measurements').update({ waist_cm: 50 }).eq('user_id', carol.id).select('id');
    expect(edit.data ?? []).toHaveLength(0);
  });

  it('supprimer son profil coach met fin aux suivis et retire l’accès aux données des élèves (retour n°14)', async () => {
    const squat = await exerciseId(carol.client, 'barbell_back_squat');
    await carol.client.rpc('save_workout', { p_workout: buildWorkout([{ exercise_id: squat, sets: [{ weight_kg: 60, reps: 5 }] }]) });
    await carol.client.from('user_settings').update({ workouts_visibility: 'private', body_metrics_visibility: 'private' } as never).eq('user_id', carol.id);
    expect((await alice.client.from('workouts').select('id').eq('user_id', carol.id)).data!.length).toBeGreaterThan(0);
    await alice.client.from('coach_certifications').insert({ coach_id: alice.id, name: 'BPJEPS AF' });
    // Une demande en attente reçue par Alice disparaît aussi.
    const pending = await stranger.client.rpc('request_coaching', { p_coach_id: alice.id });
    expect(pending.error).toBeNull();

    const { error } = await alice.client.rpc('delete_coach_profile');
    expect(error).toBeNull();

    const { data: me } = await alice.client.from('profiles').select('is_coach').eq('id', alice.id).single();
    expect(me?.is_coach).toBe(false);
    const { data: rels } = await alice.client.from('coaching_relationships').select('student_id, status').eq('coach_id', alice.id);
    expect(new Set((rels ?? []).map((r) => r.status))).toEqual(new Set(['ended']));
    expect((await alice.client.from('workouts').select('id').eq('user_id', carol.id)).data).toHaveLength(0);
    expect((await alice.client.from('body_measurements').select('id').eq('user_id', carol.id)).data).toHaveLength(0);
    expect((await alice.client.from('coach_certifications').select('id').eq('coach_id', alice.id)).data).toHaveLength(0);
    const { data: requestNotif } = await alice.client.from('notifications').select('id').eq('entity_id', pending.data);
    expect(requestNotif).toHaveLength(0);

    // Alice reste élève de Bob : ce sens-là n'est pas touché.
    const { data: asStudent } = await alice.client.from('coaching_relationships').select('status').eq('coach_id', bob.id).eq('student_id', alice.id).single();
    expect(asStudent?.status).toBe('active');

    const again = await alice.client.rpc('delete_coach_profile');
    expect(again.error?.message).toBe('not_a_coach');
    // Plus coach : elle ne peut plus inviter.
    const invite = await alice.client.rpc('invite_student', { p_student_id: stranger.id });
    expect(invite.error?.message).toBe('not_a_coach');
  });

  it('un identifiant aléatoire ne donne accès à rien', async () => {
    const res = await stranger.client.rpc('create_program_for_student', { p_student_id: randomUUID(), p_program: { name: 'x', days: [] } });
    expect(res.error?.message).toBe('not_your_student');
  });
});
