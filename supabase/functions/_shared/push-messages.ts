// Textes des notifications push (FR/EN) et catégories de préférences.
// Les catégories correspondent aux réglages de l'app (user_settings.push_preferences).

export type PushCategory = 'social' | 'comments' | 'coaching' | 'programs' | 'challenges' | 'friend_activity';

export const CATEGORY_BY_TYPE: Record<string, PushCategory | null> = {
  follow: 'social',
  follow_request: 'social',
  follow_accepted: 'social',
  like: 'social',
  comment: 'comments',
  comment_reply: 'comments',
  coach_request: 'coaching',
  coach_invite: 'coaching',
  coach_accepted: 'coaching',
  video_submitted: 'coaching',
  video_feedback: 'coaching',
  video_reviewed: 'coaching',
  program_assigned: 'programs',
  program_updated: 'programs',
  challenge_invite: 'challenges',
  challenge_started: 'challenges',
  challenge_completed: 'challenges',
  achievement_unlocked: 'challenges',
  friend_record: 'friend_activity',
  system: null,
};

interface Context {
  actor: string;
  data: Record<string, unknown>;
}

type Template = (c: Context) => { title: string; body: string };

const str = (value: unknown, fallback = '') => (typeof value === 'string' && value.length > 0 ? value : fallback);

const FR: Record<string, Template> = {
  follow: (c) => ({ title: 'Nouvel abonné', body: `${c.actor} a commencé à te suivre.` }),
  follow_request: (c) => ({ title: "Demande d'abonnement", body: `${c.actor} souhaite te suivre.` }),
  follow_accepted: (c) => ({ title: 'Demande acceptée', body: `${c.actor} a accepté ta demande d'abonnement.` }),
  like: (c) => ({ title: 'Nouveau like', body: `${c.actor} a aimé ta publication.` }),
  comment: (c) => ({ title: 'Nouveau commentaire', body: `${c.actor} : ${str(c.data.preview)}` }),
  comment_reply: (c) => ({ title: 'Nouvelle réponse', body: `${c.actor} : ${str(c.data.preview)}` }),
  coach_request: (c) => ({ title: 'Demande de coaching', body: `${c.actor} souhaite être suivi par toi.` }),
  coach_invite: (c) => ({ title: 'Invitation de coaching', body: `${c.actor} te propose de te coacher.` }),
  coach_accepted: (c) => ({ title: 'Coaching accepté', body: `${c.actor} a accepté la relation de coaching.` }),
  video_submitted: (c) => ({ title: 'Nouvelle vidéo à analyser', body: `${c.actor} t'a envoyé « ${str(c.data.title, 'une vidéo')} ».` }),
  video_feedback: (c) => ({ title: 'Retour de ton coach', body: `${c.actor} a commenté « ${str(c.data.title, 'ta vidéo')} ».` }),
  video_reviewed: (c) => ({ title: 'Vidéo analysée', body: `${c.actor} a terminé l'analyse de « ${str(c.data.title, 'ta vidéo')} ».` }),
  program_assigned: (c) => ({ title: 'Nouveau programme', body: `${c.actor} t'a attribué « ${str(c.data.program_name, 'un programme')} ».` }),
  program_updated: (c) => ({ title: 'Programme mis à jour', body: `${c.actor} a modifié « ${str(c.data.program_name, 'ton programme')} ».` }),
  challenge_invite: (c) => ({ title: 'Invitation à un challenge', body: `${c.actor} t'invite à « ${str(c.data.title)} ».` }),
  challenge_started: (c) => ({ title: 'Le challenge commence', body: `« ${str(c.data.title)} » a commencé. Bonne chance !` }),
  challenge_completed: (c) => ({ title: 'Challenge réussi 🎉', body: `Tu as terminé « ${str(c.data.title)} ».` }),
  achievement_unlocked: (c) => ({ title: 'Nouveau badge', body: `Badge débloqué : ${str(c.data.name)}.` }),
  friend_record: (c) => ({ title: 'Nouveau record', body: `${c.actor} a battu son record sur ${str(c.data.exercise_name, 'un exercice')}.` }),
  system: (c) => ({ title: 'LIFTR', body: str(c.data.message, 'Nouvelle notification') }),
};

const EN: Record<string, Template> = {
  follow: (c) => ({ title: 'New follower', body: `${c.actor} started following you.` }),
  follow_request: (c) => ({ title: 'Follow request', body: `${c.actor} wants to follow you.` }),
  follow_accepted: (c) => ({ title: 'Request accepted', body: `${c.actor} accepted your follow request.` }),
  like: (c) => ({ title: 'New like', body: `${c.actor} liked your post.` }),
  comment: (c) => ({ title: 'New comment', body: `${c.actor}: ${str(c.data.preview)}` }),
  comment_reply: (c) => ({ title: 'New reply', body: `${c.actor}: ${str(c.data.preview)}` }),
  coach_request: (c) => ({ title: 'Coaching request', body: `${c.actor} wants you as their coach.` }),
  coach_invite: (c) => ({ title: 'Coaching invitation', body: `${c.actor} offered to coach you.` }),
  coach_accepted: (c) => ({ title: 'Coaching accepted', body: `${c.actor} accepted the coaching relationship.` }),
  video_submitted: (c) => ({ title: 'New video to review', body: `${c.actor} sent you "${str(c.data.title, 'a video')}".` }),
  video_feedback: (c) => ({ title: 'Feedback from your coach', body: `${c.actor} commented on "${str(c.data.title, 'your video')}".` }),
  video_reviewed: (c) => ({ title: 'Video reviewed', body: `${c.actor} finished reviewing "${str(c.data.title, 'your video')}".` }),
  program_assigned: (c) => ({ title: 'New program', body: `${c.actor} assigned you "${str(c.data.program_name, 'a program')}".` }),
  program_updated: (c) => ({ title: 'Program updated', body: `${c.actor} updated "${str(c.data.program_name, 'your program')}".` }),
  challenge_invite: (c) => ({ title: 'Challenge invitation', body: `${c.actor} invited you to "${str(c.data.title)}".` }),
  challenge_started: (c) => ({ title: 'Challenge started', body: `"${str(c.data.title)}" has started. Good luck!` }),
  challenge_completed: (c) => ({ title: 'Challenge completed 🎉', body: `You completed "${str(c.data.title)}".` }),
  achievement_unlocked: (c) => ({ title: 'New badge', body: `Badge unlocked: ${str(c.data.name)}.` }),
  friend_record: (c) => ({ title: 'New record', body: `${c.actor} set a new record on ${str(c.data.exercise_name, 'an exercise')}.` }),
  system: (c) => ({ title: 'LIFTR', body: str(c.data.message, 'New notification') }),
};

export function buildPushMessage(type: string, locale: string | null, context: Context) {
  const table = locale?.startsWith('fr') ? FR : EN;
  const template = table[type] ?? table.system;
  const message = template(context);
  return { title: message.title.slice(0, 120), body: message.body.slice(0, 240) };
}

/** Lien profond ouvert au toucher de la notification. */
export function deepLinkFor(entityType: string | null, entityId: string | null, actorUsername: string | null): string {
  switch (entityType) {
    case 'post':
      return `/post/${entityId}`;
    case 'video_submission':
      return `/video/${entityId}`;
    case 'program':
      return `/programs/${entityId}`;
    case 'challenge':
      return `/challenges/${entityId}`;
    case 'coaching_relationship':
      return '/coaching';
    case 'workout':
      return actorUsername ? `/user/${actorUsername}` : '/activity';
    case 'profile':
      return actorUsername ? `/user/${actorUsername}` : '/activity';
    default:
      return '/activity';
  }
}
