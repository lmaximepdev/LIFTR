import { randomUUID } from 'node:crypto';

import { buildWorkout, createUser, deleteUser, exerciseId, follow, type TestUser } from './helpers';

const FEED_SELECT =
  '*, liked_by_me, saved_by_me, author:profiles!posts_author_id_fkey(id, username, display_name), workout:workouts(id, title, total_volume_kg)';

describe('Réseau social', () => {
  let alice: TestUser; // compte public
  let bob: TestUser; // abonné d'Alice
  let carol: TestUser; // non abonnée
  let dave: TestUser; // compte privé
  let alicePostId: string;

  beforeAll(async () => {
    alice = await createUser('alice');
    bob = await createUser('bob');
    carol = await createUser('carol');
    dave = await createUser('dave', { isPrivate: true });
    await follow(bob, alice);
  });

  afterAll(async () => {
    await Promise.all([alice, bob, carol, dave].map(deleteUser));
  });

  it('abonnement à un compte public : accepté immédiatement, compteurs et notification', async () => {
    const { data: link } = await bob.client.from('follows').select('status').eq('following_id', alice.id).single();
    expect(link?.status).toBe('accepted');
    const { data: profile } = await bob.client.from('profiles').select('followers_count').eq('id', alice.id).single();
    expect(profile?.followers_count).toBe(1);
    const { data: notifs } = await alice.client.from('notifications').select('type, actor_id');
    expect(notifs).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'follow', actor_id: bob.id })]));
  });

  it("le client ne peut pas forcer le statut « accepté » sur un compte privé", async () => {
    const { error } = await carol.client.from('follows').insert({ follower_id: carol.id, following_id: dave.id, status: 'accepted' });
    expect(error).not.toBeNull(); // colonne non autorisée
    const ok = await carol.client.from('follows').insert({ follower_id: carol.id, following_id: dave.id });
    expect(ok.error).toBeNull();
    const { data } = await carol.client.from('follows').select('status').eq('following_id', dave.id).single();
    expect(data?.status).toBe('pending');
  });

  it('compte privé : demande en attente, puis acceptation', async () => {
    const { data: requests } = await dave.client.from('notifications').select('type, actor_id').eq('type', 'follow_request');
    expect(requests).toHaveLength(1);
    const { error } = await dave.client.rpc('respond_follow_request', { p_follower_id: carol.id, p_accept: true });
    expect(error).toBeNull();
    const { data } = await carol.client.from('follows').select('status').eq('following_id', dave.id).single();
    expect(data?.status).toBe('accepted');
    const { data: carolNotifs } = await carol.client.from('notifications').select('type').eq('type', 'follow_accepted');
    expect(carolNotifs).toHaveLength(1);
  });

  it("publie une séance terminée et l'affiche dans le fil des abonnés", async () => {
    const bench = await exerciseId(alice.client, 'barbell_bench_press');
    const workout = buildWorkout([{ exercise_id: bench, sets: [{ weight_kg: 70, reps: 8 }] }]);
    await alice.client.rpc('save_workout', { p_workout: workout });
    const { data: postId, error } = await alice.client.rpc('create_post', {
      p_post: { type: 'workout', body: 'Bonne séance pecs 💪', visibility: 'public', workout_id: workout.id },
    });
    expect(error).toBeNull();
    alicePostId = postId;

    const { data: feed, error: feedError } = await bob.client.rpc('get_home_feed', { p_limit: 20 }).select(FEED_SELECT);
    expect(feedError).toBeNull();
    expect(feed!.map((p: { id: string }) => p.id)).toContain(alicePostId);
    const post = feed!.find((p: { id: string }) => p.id === alicePostId);
    expect(post.author.username).toBe(alice.username);
    expect(post.workout.title).toBe('Push');
    expect(post.liked_by_me).toBe(false);

    // Carol ne suit pas Alice : pas dans son fil, mais visible (publique) sur l'Explorer.
    const { data: carolFeed } = await carol.client.rpc('get_home_feed', {});
    expect(carolFeed!.map((p: { id: string }) => p.id)).not.toContain(alicePostId);
    const { data: explore } = await carol.client.rpc('get_explore_recent', {});
    expect(explore!.map((p: { id: string }) => p.id)).toContain(alicePostId);
  });

  it("interdit de publier la séance d'un autre utilisateur", async () => {
    const { data: w } = await alice.client.from('workouts').select('id').eq('user_id', alice.id).limit(1).single();
    const { error } = await bob.client.rpc('create_post', { p_post: { type: 'workout', workout_id: w!.id } });
    expect(error).not.toBeNull();
  });

  it('l’auteur modifie le texte et le titre de sa séance, personne d’autre (retour n°9)', async () => {
    const { data: post } = await alice.client.from('posts').select('workout_id, edited_at').eq('id', alicePostId).single();
    expect(post?.edited_at).toBeNull();
    const edit = await alice.client.from('posts').update({ body: 'Bonne séance pecs 💪 (+2,5 kg)' }).eq('id', alicePostId).select('body, edited_at').single();
    expect(edit.error).toBeNull();
    expect(edit.data?.edited_at).not.toBeNull(); // mention « modifié »
    const rename = await alice.client.from('workouts').update({ title: 'Push lourd' }).eq('id', post!.workout_id).select('title');
    expect(rename.data).toEqual([{ title: 'Push lourd' }]);

    // Un abonné ne peut rien modifier.
    const hijack = await bob.client.from('posts').update({ body: 'piraté' }).eq('id', alicePostId).select('id');
    expect(hijack.data ?? []).toHaveLength(0);
    const hijackTitle = await bob.client.from('workouts').update({ title: 'piraté' }).eq('id', post!.workout_id).select('id');
    expect(hijackTitle.data ?? []).toHaveLength(0);
    // Compteurs et auteur restent protégés, même pour l'auteur.
    const counters = await alice.client.from('posts').update({ like_count: 999 }).eq('id', alicePostId).select('id');
    expect(counters.error).not.toBeNull();

    const { data: seen } = await bob.client.from('posts').select('body, workout:workouts(title)').eq('id', alicePostId).single();
    expect(seen).toMatchObject({ body: 'Bonne séance pecs 💪 (+2,5 kg)', workout: { title: 'Push lourd' } });
  });

  it('respecte les publications réservées aux abonnés', async () => {
    const { data: postId } = await alice.client.rpc('create_post', {
      p_post: { type: 'text', body: 'Réservé à mes abonnés', visibility: 'followers' },
    });
    const bobSees = await bob.client.from('posts').select('id').eq('id', postId);
    expect(bobSees.data).toHaveLength(1);
    const carolSees = await carol.client.from('posts').select('id').eq('id', postId);
    expect(carolSees.data).toHaveLength(0);
  });

  it('pagine le fil par curseur sans doublons', async () => {
    for (let i = 0; i < 5; i += 1) {
      await alice.client.rpc('create_post', { p_post: { type: 'text', body: `Post ${i}` } });
    }
    const page1 = await bob.client.rpc('get_home_feed', { p_limit: 3 });
    expect(page1.data).toHaveLength(3);
    const last = page1.data![2];
    const page2 = await bob.client.rpc('get_home_feed', { p_limit: 3, p_cursor_created_at: last.created_at, p_cursor_id: last.id });
    const ids1 = page1.data!.map((p: { id: string }) => p.id);
    const ids2 = page2.data!.map((p: { id: string }) => p.id);
    expect(ids2.length).toBeGreaterThan(0);
    expect(ids1.filter((id: string) => ids2.includes(id))).toHaveLength(0);
  });

  it('like : compteur, notification, pas de doublon, unlike', async () => {
    const like = await bob.client.from('likes').insert({ post_id: alicePostId, user_id: bob.id });
    expect(like.error).toBeNull();
    const dup = await bob.client.from('likes').insert({ post_id: alicePostId, user_id: bob.id });
    expect(dup.error).not.toBeNull();

    let { data: post } = await bob.client.from('posts').select('like_count, liked_by_me').eq('id', alicePostId).single();
    expect(post?.like_count).toBe(1);
    expect(post?.liked_by_me).toBe(true);
    const { data: notif } = await alice.client.from('notifications').select('id').eq('type', 'like').eq('entity_id', alicePostId);
    expect(notif).toHaveLength(1);

    await bob.client.from('likes').delete().eq('post_id', alicePostId).eq('user_id', bob.id);
    ({ data: post } = await bob.client.from('posts').select('like_count').eq('id', alicePostId).single());
    expect(post?.like_count).toBe(0);
    // Re-like : la notification n'est pas dupliquée.
    await bob.client.from('likes').insert({ post_id: alicePostId, user_id: bob.id });
    const { data: notifAfter } = await alice.client.from('notifications').select('id').eq('type', 'like').eq('entity_id', alicePostId);
    expect(notifAfter).toHaveLength(1);
  });

  it("interdit de liker à la place de quelqu'un d'autre ou une publication invisible", async () => {
    const forged = await carol.client.from('likes').insert({ post_id: alicePostId, user_id: bob.id });
    expect(forged.error).not.toBeNull();
    const { data: privatePost } = await alice.client.rpc('create_post', { p_post: { type: 'text', body: 'privé', visibility: 'private' } });
    const hidden = await bob.client.from('likes').insert({ post_id: privatePost, user_id: bob.id });
    expect(hidden.error).not.toBeNull();
  });

  it('commentaires et réponses (un seul niveau), compteurs et notifications', async () => {
    const commentId = randomUUID();
    const c1 = await bob.client.from('comments').insert({ id: commentId, post_id: alicePostId, author_id: bob.id, body: 'Belle perf !' });
    expect(c1.error).toBeNull();
    const reply = await alice.client.from('comments').insert({ post_id: alicePostId, author_id: alice.id, parent_id: commentId, body: 'Merci 🙏' }).select().single();
    expect(reply.error).toBeNull();
    // Réponse à une réponse : rattachée au commentaire racine.
    const nested = await bob.client.from('comments').insert({ post_id: alicePostId, author_id: bob.id, parent_id: reply.data!.id, body: '👊' }).select().single();
    expect(nested.data?.parent_id).toBe(commentId);

    const { data: post } = await bob.client.from('posts').select('comment_count').eq('id', alicePostId).single();
    expect(post?.comment_count).toBe(3);
    const { data: parent } = await bob.client.from('comments').select('reply_count').eq('id', commentId).single();
    expect(parent?.reply_count).toBe(2);
    const { data: replyNotifs } = await bob.client.from('notifications').select('type').eq('type', 'comment_reply');
    expect(replyNotifs!.length).toBeGreaterThanOrEqual(1);
  });

  it("l'auteur d'une publication peut supprimer les commentaires reçus ; les autres non", async () => {
    const { data: c } = await bob.client.from('comments').insert({ post_id: alicePostId, author_id: bob.id, body: 'à supprimer' }).select().single();
    const byCarol = await carol.client.from('comments').delete().eq('id', c!.id).select();
    expect(byCarol.data ?? []).toHaveLength(0);
    const byAlice = await alice.client.from('comments').delete().eq('id', c!.id).select();
    expect(byAlice.data).toHaveLength(1);
  });

  it('limite le débit des commentaires (anti-spam)', async () => {
    let rateLimited = false;
    for (let i = 0; i < 12; i += 1) {
      const { error } = await carol.client.from('comments').insert({ post_id: alicePostId, author_id: carol.id, body: `spam ${i}` });
      if (error?.message === 'rate_limited') { rateLimited = true; break; }
    }
    expect(rateLimited).toBe(true);
  });

  it('enregistre une publication', async () => {
    const { error } = await carol.client.from('saved_posts').insert({ user_id: carol.id, post_id: alicePostId });
    expect(error).toBeNull();
    const { data } = await carol.client.rpc('get_saved_posts', {});
    expect(data!.map((p: { id: string }) => p.id)).toContain(alicePostId);
  });

  it('signale une publication (une seule fois par utilisateur)', async () => {
    const first = await carol.client.from('reports').insert({ reporter_id: carol.id, target_type: 'post', target_id: alicePostId, reason: 'spam' });
    expect(first.error).toBeNull();
    const dup = await carol.client.from('reports').insert({ reporter_id: carol.id, target_type: 'post', target_id: alicePostId, reason: 'spam' });
    expect(dup.error).not.toBeNull();
    // Le signalement n'est pas visible par l'auteur signalé.
    const { data } = await alice.client.from('reports').select('id');
    expect(data).toHaveLength(0);
  });

  it('recherche de profils (insensible aux accents) et de publications', async () => {
    await alice.client.from('profiles').update({ display_name: 'Élodie Fonte' }).eq('id', alice.id);
    const { data: profiles } = await bob.client.rpc('search_profiles', { p_query: 'elodie' });
    expect(profiles!.map((p: { id: string }) => p.id)).toContain(alice.id);
    const { data: posts } = await bob.client.rpc('search_posts', { p_query: 'séance pecs' });
    expect(posts!.map((p: { id: string }) => p.id)).toContain(alicePostId);
  });

  it('suggestions de comptes basées sur les abonnements communs', async () => {
    await follow(carol, bob); // carol → bob → alice : alice est suggérée à carol
    const { data } = await carol.client.rpc('get_follow_suggestions', { p_limit: 10 });
    expect(data!.map((p: { id: string }) => p.id)).toContain(alice.id);
  });

  it('get_profile expose relation et permissions', async () => {
    const { data } = await bob.client.rpc('get_profile', { p_username: alice.username });
    expect(data.relationship.following).toBe('accepted');
    expect(data.permissions.can_view_content).toBe(true);
    expect(data.permissions.can_view_workouts).toBe(true);
    const { data: forCarol } = await carol.client.rpc('get_profile', { p_username: alice.username });
    expect(forCarol.permissions.can_view_workouts).toBe(false);
  });

  it('blocage : contenu masqué dans les deux sens, abonnements supprimés, plus d’interaction', async () => {
    const { error } = await alice.client.from('blocks').insert({ blocker_id: alice.id, blocked_id: bob.id });
    expect(error).toBeNull();
    const { data: link } = await bob.client.from('follows').select('*').eq('following_id', alice.id);
    expect(link).toHaveLength(0);
    // Bob ne voit plus le profil d'Alice ni ses publications.
    const { data: profile } = await bob.client.from('profiles').select('id').eq('id', alice.id);
    expect(profile).toHaveLength(0);
    const { data: post } = await bob.client.from('posts').select('id').eq('id', alicePostId);
    expect(post).toHaveLength(0);
    const like = await bob.client.from('likes').insert({ post_id: alicePostId, user_id: bob.id });
    expect(like.error).not.toBeNull();
    const refollow = await bob.client.from('follows').insert({ follower_id: bob.id, following_id: alice.id });
    expect(refollow.error).not.toBeNull();
    // Alice voit toujours le profil de Bob pour pouvoir le débloquer.
    const { data: bobProfile } = await alice.client.from('profiles').select('id').eq('id', bob.id);
    expect(bobProfile).toHaveLength(1);
    // Déblocage
    await alice.client.from('blocks').delete().eq('blocked_id', bob.id);
    const { data: again } = await bob.client.from('profiles').select('id').eq('id', alice.id);
    expect(again).toHaveLength(1);
  });

  it("supprime sa propre publication mais pas celle d'un autre", async () => {
    const byCarol = await carol.client.from('posts').delete().eq('id', alicePostId).select();
    expect(byCarol.data ?? []).toHaveLength(0);
    const byAlice = await alice.client.from('posts').delete().eq('id', alicePostId).select();
    expect(byAlice.data).toHaveLength(1);
  });
});
