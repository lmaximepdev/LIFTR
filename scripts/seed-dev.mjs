#!/usr/bin/env node
/**
 * DONNÉES DE DÉMONSTRATION — DÉVELOPPEMENT LOCAL UNIQUEMENT.
 * Crée quelques comptes fictifs, séances, publications, likes, commentaires,
 * une relation coach/élève et un programme attribué, en passant par les vraies
 * API (RLS appliquée). Refuse de s'exécuter sur une URL non locale.
 *
 * Usage : npm run db:seed-dev   (stack locale démarrée)
 * Connexion de démo : demo@liftr.local / Demo-liftr-2026!
 */
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

const status = JSON.parse(execSync('npx supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString());
const url = status.API_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
  console.error(`Refus : ${url} n'est pas une stack locale.`);
  process.exit(1);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, status.SECRET_KEY, opts);
const PASSWORD = 'Demo-liftr-2026!';

const PEOPLE = [
  { email: 'demo@liftr.local', username: 'demo', name: 'Alex Demo', bio: 'Compte de démonstration local.', private: false },
  { email: 'lea@liftr.local', username: 'lea.lifts', name: 'Léa Martin', bio: 'Powerlifting · objectif 120 kg au squat 🏋️‍♀️', private: false },
  { email: 'karim@liftr.local', username: 'karim.coach', name: 'Karim Benali', bio: 'Coach force & hypertrophie.', private: false, coach: true },
  { email: 'sofia@liftr.local', username: 'sofia.fit', name: 'Sofia Rossi', bio: 'Callisthénie et mobilité.', private: true },
  { email: 'tom@liftr.local', username: 'tom.dpt', name: 'Tom Dupont', bio: 'Débutant motivé, 3 séances par semaine.', private: false },
];

async function ensureUser(p) {
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 200 });
  let user = list.users.find((u) => u.email === p.email);
  if (!user) {
    const { data, error } = await admin.auth.admin.createUser({
      email: p.email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { username: p.username, display_name: p.name, locale: 'fr', terms_version: 'dev', privacy_version: 'dev', age_confirmed: true },
    });
    if (error) throw error;
    user = data.user;
  }
  const client = createClient(url, status.PUBLISHABLE_KEY, opts);
  const { error } = await client.auth.signInWithPassword({ email: p.email, password: PASSWORD });
  if (error) throw error;
  await client.from('profiles').update({ bio: p.bio, is_private: p.private, onboarded_at: new Date().toISOString() }).eq('id', user.id);
  return { ...p, id: user.id, client };
}

const ex = {};
async function exerciseId(client, slug) {
  if (!ex[slug]) {
    const { data } = await client.from('exercises').select('id').eq('slug', slug).single();
    ex[slug] = data.id;
  }
  return ex[slug];
}

function workoutPayload(daysAgo, title, items) {
  const start = new Date(Date.now() - daysAgo * 86400000 - 2 * 3600000);
  const end = new Date(start.getTime() + 62 * 60000);
  return {
    id: randomUUID(),
    title,
    started_at: start.toISOString(),
    ended_at: end.toISOString(),
    timezone: 'Europe/Paris',
    exercises: items.map(({ id, sets }) => ({
      id: randomUUID(),
      exercise_id: id,
      rest_seconds: 120,
      sets: sets.map(([w, r]) => ({ id: randomUUID(), set_type: 'normal', weight_kg: w, reps: r, completed_at: end.toISOString() })),
    })),
  };
}

async function main() {
  const users = {};
  for (const p of PEOPLE) users[p.username] = await ensureUser(p);
  const { demo, karim, sofia, tom } = users;
  const lea = users['lea.lifts'];
  const k = users['karim.coach'];
  const s = users['sofia.fit'];
  const tm = users['tom.dpt'];
  void karim; void sofia; void tom;

  // Profil coach
  await k.client.from('coach_profiles').insert({ user_id: k.id, headline: 'Coach force & hypertrophie · 8 ans', specialties: ['strength', 'hypertrophy', 'beginners'], experience_years: 8, accepting_students: true });

  // Abonnements (demo suit tout le monde ; Sofia est privée : demande acceptée)
  for (const target of [lea, k, s, tm]) await demo.client.from('follows').insert({ follower_id: demo.id, following_id: target.id });
  await s.client.rpc('respond_follow_request', { p_follower_id: demo.id, p_accept: true }).then(() => undefined, () => undefined);
  for (const [a, b] of [[lea, demo], [k, demo], [tm, demo], [tm, lea], [lea, k]]) await a.client.from('follows').insert({ follower_id: a.id, following_id: b.id });

  // Séances et publications (progression réaliste sur 4 semaines)
  const bench = await exerciseId(demo.client, 'barbell_bench_press');
  const squat = await exerciseId(demo.client, 'barbell_back_squat');
  const dead = await exerciseId(demo.client, 'barbell_deadlift');
  const row = await exerciseId(demo.client, 'barbell_row');
  const pull = await exerciseId(demo.client, 'pull_up');
  const ohp = await exerciseId(demo.client, 'overhead_press');
  const lateral = await exerciseId(demo.client, 'lateral_raise');

  const plans = [
    { u: lea, items: (w) => [{ id: squat, sets: [[90 + w * 2.5, 5], [95 + w * 2.5, 5], [100 + w * 2.5, 3]] }, { id: dead, sets: [[120 + w * 5, 5], [130 + w * 5, 3]] }], title: 'Jambes lourdes', caption: ['Nouveau PR au squat 💥', 'Séance solide, technique propre.', 'Grosse fatigue mais tout est passé.', 'Deload léger la semaine prochaine.'] },
    { u: k, items: (w) => [{ id: bench, sets: [[100 + w * 2.5, 6], [105 + w * 2.5, 4]] }, { id: ohp, sets: [[60 + w, 8], [62.5 + w, 6]] }, { id: lateral, sets: [[12, 15], [12, 15], [12, 12]] }], title: 'Push', caption: ['Rappel : contrôle la descente au développé couché.', 'Push day 🔥', 'Les élévations latérales, en séries longues.', ''] },
    { u: tm, items: (w) => [{ id: bench, sets: [[50 + w * 2.5, 10], [50 + w * 2.5, 9], [50 + w * 2.5, 8]] }, { id: row, sets: [[45 + w * 2.5, 10], [45 + w * 2.5, 10]] }], title: 'Full body', caption: ['Première vraie séance ! Merci pour les conseils.', 'Ça progresse doucement 💪', '', 'Régulier depuis un mois.'] },
    { u: demo, items: (w) => [{ id: squat, sets: [[80 + w * 2.5, 8], [85 + w * 2.5, 6]] }, { id: bench, sets: [[70 + w * 2.5, 8], [72.5 + w * 2.5, 6]] }, { id: pull, sets: [[0, 8], [0, 7], [0, 6]] }], title: 'Haut / bas', caption: ['Séance du jour ✅', '', 'Les tractions passent mieux.', 'Bonne énergie aujourd’hui.'] },
  ];
  const postIds = [];
  for (const plan of plans) {
    for (let w = 0; w < 4; w += 1) {
      const payload = workoutPayload(24 - w * 7 - Math.floor(Math.random() * 2), plan.title, plan.items(w));
      const { error } = await plan.u.client.rpc('save_workout', { p_workout: payload });
      if (error) throw error;
      if (plan.caption[w] !== undefined && (w >= 2 || plan.caption[w])) {
        const { data } = await plan.u.client.rpc('create_post', { p_post: { type: 'workout', workout_id: payload.id, body: plan.caption[w] || null, visibility: 'public' } });
        postIds.push({ id: data, author: plan.u });
      }
    }
  }
  await s.client.rpc('create_post', { p_post: { type: 'progress', body: 'Premier muscle-up strict après 6 mois de travail. La patience paie 🙌', visibility: 'followers' } });
  await lea.client.rpc('create_post', { p_post: { type: 'text', body: 'Astuce : filmez vos séries lourdes de profil, c’est le meilleur angle pour vérifier le dos au squat.', visibility: 'public' } });

  // Likes et commentaires
  for (const { id, author } of postIds.slice(-8)) {
    for (const liker of [demo, lea, k, tm]) if (liker.id !== author.id) await liker.client.from('likes').insert({ post_id: id, user_id: liker.id });
  }
  const target = postIds.find((p) => p.author.id === lea.id);
  if (target) {
    const c = randomUUID();
    await k.client.from('comments').insert({ id: c, post_id: target.id, author_id: k.id, body: 'Superbe progression, la profondeur est parfaite.' });
    await lea.client.from('comments').insert({ post_id: target.id, author_id: lea.id, parent_id: c, body: 'Merci coach 🙏' });
    await demo.client.from('comments').insert({ post_id: target.id, author_id: demo.id, body: 'Impressionnant !' });
  }

  // Coaching : demo demande un suivi à Karim, accepté ; programme attribué
  const { data: relId } = await demo.client.rpc('request_coaching', { p_coach_id: k.id, p_message: 'Je veux progresser au développé couché.' });
  if (relId) await k.client.rpc('respond_coaching_request', { p_relationship_id: relId, p_accept: true });
  const { data: programId } = await k.client.rpc('save_program', {
    p_program: {
      name: 'Push / Pull / Legs — 8 semaines',
      duration_weeks: 8,
      status: 'active',
      days: [
        { weekday: 1, title: 'PUSH', exercises: [{ exercise_id: bench, target_sets: 4, target_reps_min: 6, target_reps_max: 8, rest_seconds: 150, instructions: 'Descente en 3 secondes.' }, { exercise_id: ohp, target_sets: 3, target_reps_min: 8, target_reps_max: 10 }] },
        { weekday: 2, title: 'PULL', exercises: [{ exercise_id: pull, target_sets: 4, target_reps_min: 6, target_reps_max: 10 }, { exercise_id: row, target_sets: 3, target_reps_min: 8, target_reps_max: 10 }] },
        { weekday: 4, title: 'LEGS', exercises: [{ exercise_id: squat, target_sets: 4, target_reps_min: 5, target_reps_max: 6 }, { exercise_id: dead, target_sets: 3, target_reps_min: 5, target_reps_max: 5 }] },
        { weekday: 5, title: 'PUSH', exercises: [{ exercise_id: bench, target_sets: 3, target_reps_min: 8, target_reps_max: 10 }, { exercise_id: lateral, target_sets: 3, target_reps_min: 12, target_reps_max: 15 }] },
      ],
    },
  });
  if (programId) await k.client.rpc('assign_program', { p_program_id: programId, p_student_id: demo.id });

  // Challenges officiels du mois
  const { data: challenges } = await demo.client.from('challenges').select('id').eq('scope', 'community').lte('starts_at', new Date().toISOString());
  for (const c of challenges ?? []) for (const u of [demo, lea, tm]) await u.client.rpc('join_challenge', { p_challenge_id: c.id });

  console.log('Données de démonstration prêtes. Connexion : demo@liftr.local /', PASSWORD);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
