/**
 * Traduction des erreurs techniques (Supabase, PostgREST, Auth, réseau) en
 * clés i18n compréhensibles par l'utilisateur.
 */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message?: string,
    public readonly cause?: unknown,
  ) {
    super(message ?? code);
    this.name = 'AppError';
  }
}

interface ErrorLike {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

const MESSAGE_MAP: Record<string, string> = {
  rate_limited: 'errors.rateLimited',
  not_authenticated: 'errors.notAuthenticated',
  forbidden: 'errors.forbidden',
  blocked: 'errors.blocked',
  comparison_not_allowed: 'errors.comparisonNotAllowed',
  coach_not_available: 'errors.coachNotAvailable',
  relationship_exists: 'errors.relationshipExists',
  not_your_student: 'errors.notYourStudent',
  challenge_ended: 'errors.challengeEnded',
  challenge_not_found: 'errors.notFound',
  program_not_found: 'errors.notFound',
  submission_not_found: 'errors.notFound',
  relationship_not_found: 'errors.notFound',
  request_not_found: 'errors.notFound',
  media_not_found: 'errors.uploadFailed',
  media_type_mismatch: 'errors.unsupportedMedia',
  invalid_payload: 'errors.invalidInput',
  messaging_not_allowed: 'errors.messagingNotAllowed',
  'Invalid login credentials': 'errors.invalidCredentials',
  'Email not confirmed': 'errors.emailNotConfirmed',
  'User already registered': 'errors.emailTaken',
};

/** Retourne une clé i18n décrivant l'erreur. */
export function errorKey(error: unknown): string {
  if (!error) return 'errors.generic';
  if (error instanceof AppError) return error.code.startsWith('errors.') ? error.code : `errors.${error.code}`;
  const e = error as ErrorLike;
  const message = e.message ?? '';
  if (MESSAGE_MAP[message]) return MESSAGE_MAP[message];
  if (/network request failed|failed to fetch|networkerror|fetch failed|timeout/i.test(message)) return 'errors.network';
  if (/password should be|weak password|at least 8/i.test(message)) return 'errors.weakPassword';
  if (e.code === '23505' && /username/i.test(message)) return 'errors.usernameTaken';
  if (e.code === '42501' || e.status === 403) return 'errors.forbidden';
  if (e.code === 'PGRST116' || e.status === 404) return 'errors.notFound';
  if (e.code === '23514' || e.code === '22023' || e.code === '22P02') return 'errors.invalidInput';
  if (e.status === 401) return 'errors.notAuthenticated';
  return 'errors.generic';
}

/** Erreurs à ne pas réessayer automatiquement (droits, validation…). */
export function isRetryable(error: unknown): boolean {
  const key = errorKey(error);
  return key === 'errors.network' || key === 'errors.generic';
}

/** Lève l'erreur Supabase si présente, sinon retourne les données (non nulles). */
export function unwrap<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  if (result.data === null || result.data === undefined) throw new AppError('notFound');
  return result.data as NonNullable<T>;
}

/** Variante pour les requêtes pouvant légitimement ne rien retourner (maybeSingle). */
export function unwrapMaybe<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}
