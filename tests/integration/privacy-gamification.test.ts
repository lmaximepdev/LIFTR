import { adminClient, buildWorkout, createUser, deleteUser, exerciseId, fakeMp4, follow, type TestUser } from './helpers';

describe('Gamification, comparaison, RGPD', () => {
  let alice: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    alice = await createUser('alice');
    bob = await createUser('bob');
    await follow(alice, bob);
    await follow(bob, alice);
  });

  afterAll(async () => {
    await Promise.all([alice, bob].map(deleteUser));
  });

  it('challenges officiels : rejoindre, progression calculée par le serveur', async () => {
    const { data: challenges } = await alice.client.from('challenges').select('id, slug, metric, target_value, starts_at')
      .eq('scope', 'community').lte('starts_at', new Date().toISOString()).gt('ends_at', new Date().toISOString());
    const monthly = challenges!.find((c) => c.slug.startsWith('monthly-12-workouts-'))!;
    expect(monthly).toBeDefined();
    expect((await alice.client.rpc('join_challenge', { p_challenge_id: monthly.id })).error).toBeNull();

    const squat = await exerciseId(alice.client, 'barbell_back_squat');
    await alice.client.rpc('save_workout', { p_workout: buildWorkout([{ exercise_id: squat, sets: [{ weight_kg: 100, reps: 5 }] }]) });

    const { data: participation } = await alice.client.from('challenge_participants').select('progress, status')
      .eq('challenge_id', monthly.id).eq('user_id', alice.id).single();
    expect(Number(participation?.progress)).toBe(1);

    const { data: board } = await bob.client.rpc('get_challenge_leaderboard', { p_challenge_id: monthly.id });
    expect(board!.find((r: { user_id: string }) => r.user_id === alice.id)?.progress).toBe(1);

    // Impossible de modifier sa progression à la main.
    const cheat = await alice.client.from('challenge_participants').update({ progress: 12 }).eq('challenge_id', monthly.id);
    expect(cheat.error).not.toBeNull();
  });

  it('débloque des badges (première séance) avec notification', async () => {
    const { data } = await alice.client.from('user_achievements').select('achievement:achievements(slug)');
    expect(data!.map((r) => (r.achievement as unknown as { slug: string }).slug)).toContain('workouts_1');
    const { data: notifs } = await alice.client.from('notifications').select('type').eq('type', 'achievement_unlocked');
    expect(notifs!.length).toBeGreaterThanOrEqual(1);
  });

  it('challenge entre amis : invitation limitée aux abonnements mutuels', async () => {
    const pullup = await exerciseId(alice.client, 'pull_up');
    const { data: id, error } = await alice.client.rpc('create_challenge', {
      p_challenge: {
        scope: 'friends', title: '50 tractions entre nous', metric: 'exercise_reps', target_value: 50,
        exercise_id: pullup, ends_at: new Date(Date.now() + 7 * 86400000).toISOString(), invite_user_ids: [bob.id],
      },
    });
    expect(error).toBeNull();
    const { data: invite } = await bob.client.from('notifications').select('type').eq('type', 'challenge_invite');
    expect(invite).toHaveLength(1);
    expect((await bob.client.rpc('join_challenge', { p_challenge_id: id })).error).toBeNull();
    // Un challenge « communautaire » ne peut pas être créé par un utilisateur.
    const community = await alice.client.rpc('create_challenge', { p_challenge: { scope: 'community', title: 'Fake', metric: 'workout_count', target_value: 1, ends_at: new Date(Date.now() + 86400000).toISOString() } });
    expect(community.error).not.toBeNull();
  });

  it('classement hebdomadaire entre abonnements (données réelles uniquement)', async () => {
    const { data, error } = await bob.client.rpc('get_leaderboard', { p_scope: 'following', p_metric: 'workouts', p_days: 7 });
    expect(error).toBeNull();
    expect(data!.map((r: { user_id: string }) => r.user_id)).toContain(alice.id);
    expect(data!.every((r: { value: number }) => Number(r.value) > 0)).toBe(true);
  });

  it('comparaison : consentement requis des deux côtés', async () => {
    const ok = await bob.client.rpc('compare_with_user', { p_other: alice.id });
    expect(ok.error).toBeNull();
    const squatLift = ok.data.lifts.find((l: { slug: string }) => l.slug === 'barbell_back_squat');
    expect(Number(squatLift.other.max_weight)).toBe(100);
    expect(Number(squatLift.other.estimated_1rm)).toBeCloseTo(116.67, 1);

    await alice.client.from('user_settings').update({ allow_comparisons: false }).eq('user_id', alice.id);
    const refused = await bob.client.rpc('compare_with_user', { p_other: alice.id });
    expect(refused.error?.message).toBe('comparison_not_allowed');
  });

  it('export RGPD complet de mes données (et uniquement les miennes)', async () => {
    const { data, error } = await alice.client.rpc('export_my_data');
    expect(error).toBeNull();
    expect(data.format).toBe('liftr-export-v1');
    expect(data.account.email).toBe(alice.email);
    expect(data.workouts.length).toBe(1);
    expect(data.workouts[0].exercises[0].sets.length).toBe(1);
    expect(data.following).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain(bob.email);
  });

  it('suppression de compte : toutes les données et médias supprimés réellement', async () => {
    const temp = await createUser('temp');
    const squat = await exerciseId(temp.client, 'barbell_back_squat');
    await temp.client.rpc('save_workout', { p_workout: buildWorkout([{ exercise_id: squat, sets: [{ weight_kg: 80, reps: 5 }] }]) });
    await temp.client.rpc('create_post', { p_post: { type: 'text', body: 'bientôt supprimé' } });
    await follow(temp, alice);
    const path = `${temp.id}/clip.mp4`;
    await temp.client.storage.from('post-media').upload(path, fakeMp4(), { contentType: 'video/mp4' });

    // Ce que fait l'Edge Function delete-account (clé secrète côté serveur uniquement) :
    const admin = adminClient();
    const { data: files } = await admin.storage.from('post-media').list(temp.id);
    await admin.storage.from('post-media').remove(files!.map((f) => `${temp.id}/${f.name}`));
    const del = await admin.auth.admin.deleteUser(temp.id);
    expect(del.error).toBeNull();

    for (const table of ['profiles', 'workouts', 'posts', 'follows', 'user_settings']) {
      const column = table === 'profiles' ? 'id' : table === 'posts' ? 'author_id' : table === 'follows' ? 'follower_id' : 'user_id';
      const { count } = await admin.from(table).select('*', { count: 'exact', head: true }).eq(column, temp.id);
      expect({ table, count }).toEqual({ table, count: 0 });
    }
    const { data: remaining } = await admin.storage.from('post-media').list(temp.id);
    expect(remaining ?? []).toHaveLength(0);
    const { data: aliceProfile } = await admin.from('profiles').select('followers_count').eq('id', alice.id).single();
    expect(aliceProfile?.followers_count).toBe(1); // seul Bob reste abonné
  });
});
