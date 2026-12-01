import { unwrap, unwrapMaybe } from '@/lib/errors';
import { mediaService } from '@/services/media/media-service';
import type { LocalMediaFile, MediaRef, UploadProgress } from '@/services/media/types';
import { supabase } from '@/services/supabase/client';
import type { Database, Json } from '@/types/database';

import { PROFILE_MINI, type MiniProfile } from '../social/api';

export type SubmissionStatus = Database['public']['Enums']['submission_status'];

export async function fetchCoachProfile(userId: string) {
  return unwrapMaybe(
    await supabase.from('coach_profiles').select('*, coach_certifications(id, name, issuer, year, verification_status)').eq('user_id', userId).maybeSingle(),
  );
}

export interface CoachProfileInput {
  professional_name: string | null;
  headline: string | null;
  bio: string | null;
  specialties: string[];
  experience_years: number | null;
  accepting_students: boolean;
}

export async function saveCoachProfile(userId: string, input: CoachProfileInput, exists: boolean) {
  if (exists) {
    unwrap(await supabase.from('coach_profiles').update(input).eq('user_id', userId).select('user_id'));
  } else {
    unwrap(await supabase.from('coach_profiles').insert({ user_id: userId, ...input }).select('user_id'));
  }
}

export async function addCertification(coachId: string, input: { name: string; issuer: string | null; year: number | null }) {
  unwrap(await supabase.from('coach_certifications').insert({ coach_id: coachId, ...input }).select('id'));
}

export async function deleteCertification(id: string) {
  unwrap(await supabase.from('coach_certifications').delete().eq('id', id).select('id'));
}

export interface Relationship {
  id: string;
  coach_id: string;
  student_id: string;
  status: Database['public']['Enums']['coaching_status'];
  initiated_by: string;
  share_workouts: boolean;
  share_records: boolean;
  share_body_metrics: boolean;
  message: string | null;
  created_at: string;
  responded_at: string | null;
  coach: MiniProfile | null;
  student: MiniProfile | null;
}

export async function fetchRelationships() {
  return unwrap(
    await supabase
      .from('coaching_relationships')
      .select(
        `id, coach_id, student_id, status, initiated_by, share_workouts, share_records, share_body_metrics, message, created_at, responded_at,
         coach:profiles!coaching_relationships_coach_id_fkey(${PROFILE_MINI}), student:profiles!coaching_relationships_student_id_fkey(${PROFILE_MINI})`,
      )
      .in('status', ['pending', 'active'])
      .order('created_at', { ascending: false }),
  ) as unknown as Relationship[];
}

export const requestCoaching = async (coachId: string, message?: string) =>
  unwrap(await supabase.rpc('request_coaching', { p_coach_id: coachId, p_message: message || undefined })) as string;
export const inviteStudent = async (studentId: string, message?: string) =>
  unwrap(await supabase.rpc('invite_student', { p_student_id: studentId, p_message: message || undefined })) as string;
export const respondCoaching = async (id: string, accept: boolean) => {
  const { error } = await supabase.rpc('respond_coaching_request', { p_relationship_id: id, p_accept: accept });
  if (error) throw error;
};
export const endCoaching = async (id: string) => {
  const { error } = await supabase.rpc('end_coaching', { p_relationship_id: id });
  if (error) throw error;
};
export const updateSharing = async (id: string, sharing: { workouts: boolean; records: boolean; bodyMetrics: boolean }) => {
  const { error } = await supabase.rpc('update_coaching_sharing', {
    p_relationship_id: id,
    p_share_workouts: sharing.workouts,
    p_share_records: sharing.records,
    p_share_body_metrics: sharing.bodyMetrics,
  });
  if (error) throw error;
};
export const assignProgram = async (programId: string, studentId: string, startDate?: string) =>
  unwrap(await supabase.rpc('assign_program', { p_program_id: programId, p_student_id: studentId, p_start_date: startDate })) as string;

// ------------------------------------------------------------- Vidéos
export const SUBMISSION_SELECT = `id, student_id, coach_id, relationship_id, title, student_note, status, coach_summary, reviewed_at, created_at, exercise_id,
  media:media_assets(id, provider, bucket, object_path, thumbnail_path, duration_ms, width, height, size_bytes),
  student:profiles!video_submissions_student_id_fkey(${PROFILE_MINI}), coach:profiles!video_submissions_coach_id_fkey(${PROFILE_MINI}),
  exercise:exercises(id, name, translations)`;

export interface Submission {
  id: string;
  student_id: string;
  coach_id: string;
  relationship_id: string;
  title: string;
  student_note: string | null;
  status: SubmissionStatus;
  coach_summary: string | null;
  reviewed_at: string | null;
  created_at: string;
  exercise_id: string | null;
  media: { id: string; provider: MediaRef['provider']; bucket: string; object_path: string; thumbnail_path: string | null; duration_ms: number | null; width: number | null; height: number | null; size_bytes: number | null } | null;
  student: MiniProfile | null;
  coach: MiniProfile | null;
  exercise: { id: string; name: string; translations: unknown } | null;
}

export async function fetchSubmissions(scope: 'student' | 'coach', userId: string) {
  return unwrap(
    await supabase
      .from('video_submissions')
      .select(SUBMISSION_SELECT)
      .eq(scope === 'student' ? 'student_id' : 'coach_id', userId)
      .order('created_at', { ascending: false })
      .limit(100),
  ) as unknown as Submission[];
}

export async function fetchSubmission(id: string) {
  return unwrap(await supabase.from('video_submissions').select(SUBMISSION_SELECT).eq('id', id).single()) as unknown as Submission;
}

/**
 * Envoi d'une vidéo au coach : upload (reprenable) dans le bucket privé, puis
 * enregistrement vérifié côté serveur, puis création de la soumission.
 */
export async function submitVideo(input: {
  submissionId: string;
  userId: string;
  relationshipId: string;
  video: LocalMediaFile;
  thumbnail: LocalMediaFile | null;
  title: string;
  note?: string;
  exerciseId?: string | null;
  onProgress?: (p: UploadProgress) => void;
}) {
  const base = `${input.userId}/${input.submissionId}`;
  const ext = input.video.mimeType === 'video/quicktime' ? 'mov' : 'mp4';
  const uploaded = await mediaService.uploadAndRegister(input.video, 'coach_video', `${base}/video.${ext}`, {
    thumbnail: input.thumbnail ? { file: input.thumbnail, path: `${base}/thumb.jpg` } : undefined,
    onProgress: input.onProgress,
    resumeKey: input.submissionId,
  });
  unwrap(
    await supabase.rpc('create_video_submission', {
      p_id: input.submissionId,
      p_relationship_id: input.relationshipId,
      p_media_id: uploaded.mediaId,
      p_title: input.title,
      p_note: input.note || undefined,
      p_exercise_id: input.exerciseId ?? undefined,
    }),
  );
}

export async function deleteSubmission(id: string) {
  const refs = unwrap(await supabase.rpc('delete_video_submission', { p_submission_id: id })) as { provider: MediaRef['provider']; bucket: string; paths: string[] };
  // Base supprimée d'abord ; puis les fichiers via l'abstraction (fournisseur indifférent).
  await mediaService.remove(refs.paths.map((path) => ({ provider: refs.provider, bucket: refs.bucket, path })));
}

export async function reviewSubmission(id: string, status: SubmissionStatus, summary?: string) {
  const { error } = await supabase.rpc('review_video_submission', { p_submission_id: id, p_status: status, p_summary: summary || undefined });
  if (error) throw error;
}

export interface VideoComment {
  id: string;
  submission_id: string;
  author_id: string;
  timestamp_ms: number | null;
  body: string;
  created_at: string;
  author: MiniProfile | null;
}

export async function fetchVideoComments(submissionId: string) {
  return unwrap(
    await supabase
      .from('video_comments')
      .select(`id, submission_id, author_id, timestamp_ms, body, created_at, author:profiles!video_comments_author_id_fkey(${PROFILE_MINI})`)
      .eq('submission_id', submissionId)
      .order('timestamp_ms', { ascending: true, nullsFirst: false })
      .order('created_at'),
  ) as unknown as VideoComment[];
}

export async function addVideoComment(input: { id: string; submissionId: string; authorId: string; timestampMs: number | null; body: string }) {
  unwrap(
    await supabase
      .from('video_comments')
      .insert({ id: input.id, submission_id: input.submissionId, author_id: input.authorId, timestamp_ms: input.timestampMs, body: input.body.trim() })
      .select('id'),
  );
}

export async function deleteVideoComment(id: string) {
  unwrap(await supabase.from('video_comments').delete().eq('id', id).select('id'));
}

/** Arrêter d'être coach : le serveur met fin aux suivis en cours (l'accès aux données des élèves cesse). */
export const deleteCoachProfile = async () => {
  unwrap(await supabase.rpc('delete_coach_profile'));
};

/** Programme créé directement pour un élève (pas de modèle dans « Mes programmes »). */
export const createProgramForStudent = async (studentId: string, program: Json) =>
  unwrap(await supabase.rpc('create_program_for_student', { p_student_id: studentId, p_program: program })) as string;
