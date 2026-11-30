/** Écran à ouvrir pour une notification (centre d'activité et notifications push). */
export function notificationTarget(n: { entity_type: string | null; entity_id: string | null; actor?: { username: string } | null }): string | null {
  switch (n.entity_type) {
    case 'post':
      return `/post/${n.entity_id}`;
    case 'video_submission':
      return `/video/${n.entity_id}`;
    case 'program':
      return `/programs/${n.entity_id}`;
    case 'challenge':
      return `/challenges/${n.entity_id}`;
    case 'coaching_relationship':
      return '/coaching';
    case 'achievement':
      return '/challenges';
    default:
      return n.actor ? `/user/${n.actor.username}` : null;
  }
}
