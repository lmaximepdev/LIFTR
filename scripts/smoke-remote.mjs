#!/usr/bin/env node
/**
 * Vérification de bout en bout d'un projet Supabase DÉPLOYÉ.
 *
 * Crée 3 comptes TEMPORAIRES avec la clé publishable (exactement comme l'app),
 * vérifie les règles essentielles (séances, records, social, confidentialité,
 * stockage privé, coaching vidéo), puis SUPPRIME ces comptes et leurs fichiers
 * via la fonction serveur delete-account (elle aussi vérifiée), même en cas d'échec.
 *
 * Usage :
 *   LIFTR_SMOKE_URL=https://<ref>.supabase.co LIFTR_SMOKE_KEY=sb_publishable_xxx node scripts/smoke-remote.mjs
 * Prérequis : la confirmation des e-mails doit être désactivée (sinon les comptes
 * temporaires ne peuvent pas se connecter).
 */
import { randomUUID } from 'node:crypto';

import { createClient } from '@supabase/supabase-js';

const url = process.env.LIFTR_SMOKE_URL?.replace(/\/$/, '');
const key = process.env.LIFTR_SMOKE_KEY;
if (!url || !key) {
  console.error('Variables requises : LIFTR_SMOKE_URL et LIFTR_SMOKE_KEY (clé publishable).');
  process.exit(1);
}
if (key.startsWith('sb_secret_')) {
  console.error('Refus : utiliser la clé publishable, jamais la clé secrète.');
  process.exit(1);
}

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const run = randomUUID().replace(/-/g, '').slice(0, 8);
const users = [];
let failures = 0;

function check(label, ok, detail = '') {
  if (!ok) failures += 1;
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? ` — ${detail}` : ''}`);
}

async function signUp(tag) {
  const client = createClient(url, key, options);
  const email = `liftr-smoke-${run}-${tag}@example.com`;
  const password = `Smoke-${randomUUID()}`;
  const username = `smoke_${run}_${tag}`;
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: { username, display_name: `Test ${tag.toUpperCase()}`, locale: 'fr', terms_version: '2026-11-30', privacy_version: '2026-11-30', age_confirmed: true },
    },
  });
  if (error) throw new Error(`Inscription ${tag} : ${error.message}`);
  if (!data.session) throw new Error('Aucune session : la confirmation des e-mails est active.');
  const user = { tag, id: data.user.id, email, password, username, client, token: data.session.access_token };
  users.push(user);
  return user;
}

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();
function workout(exerciseId, sets, ago) {
  const started = daysAgo(ago);
  const ended = new Date(Date.parse(started) + 50 * 60_000).toISOString();
  return {
    id: randomUUID(),
    title: 'Séance de vérification',
    started_at: started,
    ended_at: ended,
    timezone: 'Europe/Paris',
    exercises: [
      {
        id: randomUUID(),
        exercise_id: exerciseId,
        rest_seconds: 120,
        sets: sets.map(([weight_kg, reps, rpe]) => ({
          id: randomUUID(), set_type: 'normal', weight_kg, reps, completed_at: ended, ...(rpe === undefined ? {} : { rpe }),
        })),
      },
    ],
  };
}

const jpeg = () => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(512).fill(0), 0xff, 0xd9]);
function mp4(bytes = 2048) {
  const data = new Uint8Array(bytes);
  [0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32].forEach((b, i) => (data[i] = b));
  return data;
}

async function main() {
  const a = await signUp('a');
  const b = await signUp('b');
  const c = await signUp('c');
  check('inscription et connexion de 3 comptes temporaires', true);

  const profile = await a.client.from('profiles').select('username').eq('id', a.id).single();
  check('profil créé par le serveur à l’inscription', profile.data?.username === a.username, profile.error?.message);

  const library = await a.client.from('exercises').select('id', { count: 'exact', head: true }).is('owner_id', null);
  check('bibliothèque de 201 exercices', library.count === 201, String(library.count));

  // --- Entraînement ---------------------------------------------------------
  const bench = (await a.client.from('exercises').select('id').eq('slug', 'barbell_bench_press').single()).data.id;
  const first = await a.client.rpc('save_workout', { p_workout: workout(bench, [[60, 8], [65, 6]], 3) });
  check('enregistrement d’une séance', !first.error, first.error?.message);
  const heavier = workout(bench, [[72.5, 5]], 1);
  const second = await a.client.rpc('save_workout', { p_workout: heavier });
  const recordTypes = (second.data?.new_records ?? []).map((r) => r.record_type);
  check('records calculés par le serveur', recordTypes.length > 0, recordTypes.join(', '));
  await a.client.rpc('save_workout', { p_workout: heavier });
  const count = await a.client.from('workouts').select('id', { count: 'exact', head: true }).eq('user_id', a.id);
  check('renvoi d’une séance sans doublon (hors-ligne)', count.count === 2, `${count.count} séances`);
  // Échauffement séparé (retour 19) : exclu du volume et des totaux.
  const warm = workout(bench, [[40, 15]], 0);
  warm.exercises[0].is_warmup = true;
  warm.exercises.push({ ...workout(bench, [[60, 5]], 0).exercises[0] });
  const warmSave = await a.client.rpc('save_workout', { p_workout: warm });
  const warmTotals = await a.client.from('workouts').select('total_volume_kg, total_sets, exercise_count').eq('id', warm.id).single();
  // Pause (retour 24) : exclue de la durée enregistrée.
  const pausedWorkout = { ...workout(bench, [[50, 10]], 0), paused_seconds: 600 };
  const pausedSave = await a.client.rpc('save_workout', { p_workout: pausedWorkout });
  const pausedRow = await a.client.from('workouts').select('duration_seconds, paused_seconds').eq('id', pausedWorkout.id).single();
  check('pause exclue de la durée de la séance',
    !pausedSave.error && pausedRow.data?.duration_seconds === 50 * 60 - 600 && pausedRow.data?.paused_seconds === 600,
    pausedSave.error?.message ?? JSON.stringify(pausedRow.data));
  check('échauffement exclu du volume et des totaux',
    !warmSave.error && Number(warmTotals.data?.total_volume_kg) === 300 && warmTotals.data?.total_sets === 1 && warmTotals.data?.exercise_count === 1,
    warmSave.error?.message ?? JSON.stringify(warmTotals.data));

  // --- Social ---------------------------------------------------------------
  const post = await a.client.rpc('create_post', { p_post: { type: 'workout', workout_id: heavier.id, body: 'Vérification', visibility: 'public' } });
  check('publication d’une séance', !post.error, post.error?.message);
  const follow = await b.client.from('follows').insert({ follower_id: b.id, following_id: a.id });
  check('abonnement', !follow.error, follow.error?.message);
  const feed = await b.client.rpc('get_home_feed', { p_limit: 20 }).select('id');
  check('la publication apparaît dans le fil de l’abonné', (feed.data ?? []).some((p) => p.id === post.data), feed.error?.message);
  const like = await b.client.from('likes').insert({ post_id: post.data, user_id: b.id });
  check('like', !like.error, like.error?.message);
  const comment = await b.client.from('comments').insert({ post_id: post.data, author_id: b.id, body: 'Bravo !' });
  check('commentaire', !comment.error, comment.error?.message);
  const notifications = await a.client.from('notifications').select('type').in('type', ['like', 'comment', 'follow']);
  check('notifications créées (abonnement, like, commentaire)', (notifications.data ?? []).length >= 3, (notifications.data ?? []).map((n) => n.type).join(', '));
  await b.client.from('posts').update({ like_count: 9999 }).eq('id', post.data);
  const counter = await a.client.from('posts').select('like_count').eq('id', post.data).single();
  check('compteur de likes impossible à falsifier', counter.data?.like_count === 1, String(counter.data?.like_count));

  const secret = await a.client.rpc('create_post', { p_post: { type: 'text', body: 'Privé', visibility: 'private' } });
  const peek = await c.client.from('posts').select('id').eq('id', secret.data);
  check('publication privée invisible pour un inconnu', (peek.data ?? []).length === 0);

  // --- Stockage -------------------------------------------------------------
  const imagePath = `${a.id}/${randomUUID()}/0.jpg`;
  const upload = await a.client.storage.from('post-media').upload(imagePath, jpeg(), { contentType: 'image/jpeg' });
  check('envoi d’une photo dans son espace', !upload.error, upload.error?.message);
  const forged = await c.client.storage.from('post-media').upload(`${a.id}/${randomUUID()}/x.jpg`, jpeg(), { contentType: 'image/jpeg' });
  check('envoi refusé dans l’espace d’un autre utilisateur', !!forged.error);
  const publicUrl = a.client.storage.from('post-media').getPublicUrl(imagePath).data.publicUrl;
  const anonymous = await fetch(publicUrl);
  check('fichier privé inaccessible par son adresse publique', anonymous.status >= 400, `HTTP ${anonymous.status}`);

  // --- Coaching vidéo -------------------------------------------------------
  const coachProfile = await a.client.from('coach_profiles').insert({ user_id: a.id, specialties: ['strength'] });
  check('création d’un profil coach', !coachProfile.error, coachProfile.error?.message);
  const relationship = await b.client.rpc('request_coaching', { p_coach_id: a.id, p_message: 'Vérification' });
  const accepted = await a.client.rpc('respond_coaching_request', { p_relationship_id: relationship.data, p_accept: true });
  check('demande de coaching acceptée', !relationship.error && !accepted.error, relationship.error?.message ?? accepted.error?.message);
  // Ressenti (RPE) de 0 à 10 noté par l'élève, lu par son coach (retour n°13).
  const felt = workout(bench, [[40, 10, 0], [80, 8, 8.5]], 0);
  const feltSave = await b.client.rpc('save_workout', { p_workout: felt });
  const coachSets = await a.client.from('workout_sets').select('rpe').eq('workout_id', felt.id).order('position');
  check('le coach lit le ressenti RPE (0–10) des séries de son élève',
    !feltSave.error && JSON.stringify((coachSets.data ?? []).map((s) => Number(s.rpe))) === '[0,8.5]',
    feltSave.error?.message ?? coachSets.error?.message ?? JSON.stringify(coachSets.data));
  const tooHard = await b.client.rpc('save_workout', { p_workout: workout(bench, [[80, 8, 11]], 0) });
  check('RPE hors de 0–10 refusé par le serveur', !!tooHard.error);
  // Coaching v2 (retours 16 et 17) : programme créé pour l'élève, bilans partagés à la demande.
  const studentProgram = await a.client.rpc('create_program_for_student', { p_student_id: b.id, p_program: { name: 'Vérification', duration_weeks: 4, days: [] } });
  const seenProgram = studentProgram.data ? await b.client.from('training_programs').select('assigned_to').eq('id', studentProgram.data).single() : null;
  const ownTemplates = await a.client.from('training_programs').select('id').eq('owner_id', a.id).is('assigned_to', null);
  check('programme créé directement pour l’élève, sans modèle chez le coach',
    !studentProgram.error && seenProgram?.data?.assigned_to === b.id && (ownTemplates.data ?? []).length === 0,
    studentProgram.error?.message);
  const checkin = await b.client.from('body_measurements').insert({ user_id: b.id, measured_on: new Date().toISOString().slice(0, 10), bodyweight_kg: 70, waist_cm: 78 });
  const hiddenCheckin = await a.client.from('body_measurements').select('id').eq('user_id', b.id);
  await b.client.rpc('update_coaching_sharing', { p_relationship_id: relationship.data, p_share_workouts: true, p_share_records: true, p_share_body_metrics: true });
  const sharedCheckin = await a.client.from('body_measurements').select('waist_cm').eq('user_id', b.id);
  check('bilan de l’élève visible par le coach seulement après partage',
    !checkin.error && (hiddenCheckin.data ?? []).length === 0 && Number(sharedCheckin.data?.[0]?.waist_cm) === 78,
    checkin.error?.message ?? JSON.stringify({ hidden: hiddenCheckin.data, shared: sharedCheckin.data }));
  // Programmes : séries détaillées et durée (retours 27-28).
  const rower = (await a.client.from('exercises').select('id').eq('slug', 'rowing_machine').single()).data.id;
  const detailedSets = [{ reps: 5, weight_kg: 100 }, { reps: 8, weight_kg: 85 }, { reps: 8, weight_kg: 85 }, { reps: 8, weight_kg: 85 }];
  const detailed = await a.client.rpc('create_program_for_student', {
    p_student_id: b.id,
    p_program: { name: 'Séries détaillées', days: [{ weekday: 1, title: 'A', exercises: [
      { exercise_id: rower, target_sets: 1, target_duration_seconds: 600, is_warmup: true },
      { exercise_id: bench, set_targets: detailedSets },
    ] }] },
  });
  const detailedRows = detailed.data
    ? await b.client.from('program_exercises').select('position, target_sets, target_duration_seconds, set_targets, program_days!inner(program_id)').eq('program_days.program_id', detailed.data).order('position')
    : null;
  check('programme : durée (rameur) et séries détaillées 1 × 5 puis 3 × 8',
    !detailed.error && detailedRows?.data?.[0]?.target_duration_seconds === 600 && detailedRows?.data?.[1]?.target_sets === 4
      && JSON.stringify(detailedRows?.data?.[1]?.set_targets) === JSON.stringify(detailedSets),
    detailed.error?.message ?? JSON.stringify(detailedRows?.data));
  // Photo de bilan (retour 30) : privée, visible par le coach qui a le partage, jamais par un inconnu.
  const { data: bCheckin } = await b.client.from('body_measurements').select('id').eq('user_id', b.id).limit(1).single();
  const photoPath = `${b.id}/${bCheckin.id}/${randomUUID()}.jpg`;
  const photoUpload = await b.client.storage.from('checkin-photos').upload(photoPath, jpeg(), { contentType: 'image/jpeg' });
  const photoRow = await b.client.from('body_measurement_photos').insert({ measurement_id: bCheckin.id, user_id: b.id, object_path: photoPath });
  const coachPhoto = await a.client.storage.from('checkin-photos').createSignedUrl(photoPath, 60);
  const coachPhotoFetch = coachPhoto.data ? await fetch(coachPhoto.data.signedUrl) : null;
  const strangerPhoto = await c.client.storage.from('checkin-photos').createSignedUrl(photoPath, 60);
  check('photo de bilan : visible par le coach (partage), refusée à un inconnu',
    !photoUpload.error && !photoRow.error && coachPhotoFetch?.status === 200 && !!strangerPhoto.error,
    photoUpload.error?.message ?? photoRow.error?.message ?? coachPhoto.error?.message ?? `HTTP ${coachPhotoFetch?.status}`);
  const submissionId = randomUUID();
  const videoPath = `${b.id}/${submissionId}/video.mp4`;
  const video = await b.client.storage.from('coach-videos').upload(videoPath, mp4(), { contentType: 'video/mp4' });
  const media = await b.client.rpc('register_media', { p_bucket: 'coach-videos', p_object_path: videoPath, p_kind: 'video', p_duration_ms: 8000 });
  const submission = await b.client.rpc('create_video_submission', {
    p_id: submissionId,
    p_relationship_id: relationship.data,
    p_media_id: media.data,
    p_title: 'Vérification',
    p_note: null,
  });
  check('envoi d’une vidéo privée au coach', !video.error && !media.error && !submission.error, video.error?.message ?? media.error?.message ?? submission.error?.message);
  const coachUrl = await a.client.storage.from('coach-videos').createSignedUrl(videoPath, 60);
  const coachFetch = coachUrl.data ? await fetch(coachUrl.data.signedUrl) : null;
  check('le coach peut regarder la vidéo (lien temporaire)', coachFetch?.status === 200, coachUrl.error?.message ?? `HTTP ${coachFetch?.status}`);
  const strangerUrl = await c.client.storage.from('coach-videos').createSignedUrl(videoPath, 60);
  check('un inconnu ne peut pas obtenir la vidéo', !!strangerUrl.error);

  // --- Messagerie privée ----------------------------------------------------
  // B suit A : A peut écrire à B ; C (inconnu) ne voit rien et ne peut rien écrire.
  const conversation = await a.client.rpc('start_conversation', { p_user_id: b.id });
  const firstMessage = await a.client.from('messages').insert({ conversation_id: conversation.data, sender_id: a.id, body: 'Vérification messagerie' });
  check('message privé envoyé', !conversation.error && !firstMessage.error, conversation.error?.message ?? firstMessage.error?.message);
  const received = await b.client.from('messages').select('body').eq('conversation_id', conversation.data);
  check('le destinataire lit le message', (received.data ?? []).length === 1);
  const spy = await c.client.from('messages').select('id').eq('conversation_id', conversation.data);
  const intrusion = await c.client.from('messages').insert({ conversation_id: conversation.data, sender_id: c.id, body: 'intrus' });
  check('conversation invisible et fermée aux autres', (spy.data ?? []).length === 0 && !!intrusion.error);
  const notAllowed = await c.client.rpc('start_conversation', { p_user_id: a.id });
  check('impossible d’écrire à quelqu’un qui ne nous suit pas', notAllowed.error?.message === 'messaging_not_allowed', notAllowed.error?.message);

  // --- Message vocal ----------------------------------------------------------
  const voiceId = randomUUID();
  const voicePath = `${a.id}/${conversation.data}/${voiceId}.m4a`;
  const voiceUpload = await a.client.storage.from('message-audio').upload(voicePath, Uint8Array.from({ length: 4096 }, (_, i) => i % 256), { contentType: 'audio/mp4' });
  const voiceMessage = await a.client.from('messages').insert({ id: voiceId, conversation_id: conversation.data, sender_id: a.id, kind: 'voice', media_path: voicePath, duration_ms: 3000 });
  check('message vocal envoyé', !voiceUpload.error && !voiceMessage.error, voiceUpload.error?.message ?? voiceMessage.error?.message);
  const listen = await b.client.storage.from('message-audio').createSignedUrl(voicePath, 60);
  const listenFetch = listen.data ? await fetch(listen.data.signedUrl) : null;
  check('le destinataire peut écouter le vocal', listenFetch?.status === 200, listen.error?.message ?? `HTTP ${listenFetch?.status}`);
  const eavesdrop = await c.client.storage.from('message-audio').createSignedUrl(voicePath, 60);
  check('un inconnu ne peut pas écouter le vocal', !!eavesdrop.error);

  // --- Ne plus être coach (retour 14) -----------------------------------------
  const stop = await a.client.rpc('delete_coach_profile');
  const afterStop = await a.client.from('coaching_relationships').select('status').eq('id', relationship.data).single();
  const lostAccess = await a.client.from('body_measurements').select('id').eq('user_id', b.id);
  check('ne plus être coach : suivis terminés et accès aux bilans retiré',
    !stop.error && afterStop.data?.status === 'ended' && (lostAccess.data ?? []).length === 0,
    stop.error?.message ?? afterStop.data?.status);
}

async function cleanup() {
  for (const user of users) {
    const response = await fetch(`${url}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
    check(`suppression du compte temporaire ${user.tag} et de ses fichiers`, response.ok, response.ok ? '' : `HTTP ${response.status} ${await response.text()}`);
    const retry = await createClient(url, key, options).auth.signInWithPassword({ email: user.email, password: user.password });
    check(`le compte ${user.tag} n’existe plus`, !!retry.error);
  }
}

try {
  await main();
} catch (error) {
  failures += 1;
  console.log(`✗ arrêt inattendu — ${error.message}`);
} finally {
  await cleanup();
  console.log(failures === 0 ? '\nTout est conforme.' : `\n${failures} vérification(s) en échec.`);
  process.exit(failures === 0 ? 0 : 1);
}
