import { router } from 'expo-router';
import { GraduationCap, UserCheck } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Sheet, Text, TextField, confirm, toast } from '@/components/ui';
import { useMyProfile } from '@/features/auth/AuthProvider';
import type { CoachingLink, ProfilePayload } from '@/features/social/api';
import { errorKey } from '@/lib/errors';

import { endCoaching, inviteStudent, requestCoaching, respondCoaching } from '../api';
import { useInvalidateCoaching } from '../hooks';

interface Props {
  profileId: string;
  displayName: string;
  isCoach: boolean;
  coach: ProfilePayload['coach'];
  coaching: ProfilePayload['coaching'];
  links?: ProfilePayload['coaching_links'];
}

/**
 * Actions de coaching sur un profil, dans les DEUX sens et indépendamment (retour n°15) :
 * cette personne peut me coacher (je demande un suivi) ET je peux la coacher (je propose un suivi),
 * même si nous sommes tous les deux coachs. Toute relation exige l'accord explicite des deux parties.
 */
export function CoachingActions({ profileId, displayName, isCoach, coach, coaching, links }: Props) {
  const { t } = useTranslation();
  const me = useMyProfile();
  const invalidate = useInvalidateCoaching();
  const [sheet, setSheet] = useState<'request' | 'invite' | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await fn();
      if (success) toast.success(success);
      await invalidate();
    } catch (error) {
      toast.error(t(errorKey(error)));
    } finally {
      setBusy(false);
      setSheet(null);
      setMessage('');
    }
  };

  // Ancien serveur (sans coaching_links) : on retombe sur la relation unique.
  const fallback = (role: 'coach' | 'student'): CoachingLink | null =>
    coaching && coaching.role === role && (coaching.status === 'pending' || coaching.status === 'active')
      ? { relationship_id: coaching.relationship_id, status: coaching.status, initiated_by_me: coaching.initiated_by_me }
      : null;
  const asStudent = links ? links.as_student : fallback('student'); // cette personne me coache
  const asCoach = links ? links.as_coach : fallback('coach'); // je coache cette personne

  const incoming = (key: string, label: string, link: CoachingLink) => (
    <Card key={key} style={styles.incoming} testID={`coaching-incoming-${key}`}>
      <Text variant="subheadMedium">{label}</Text>
      <View style={styles.row}>
        <Button title={t('coach.accept')} size="sm" loading={busy} onPress={() => void run(() => respondCoaching(link.relationship_id, true))} />
        <Button title={t('coach.decline')} variant="secondary" size="sm" onPress={() => void run(() => respondCoaching(link.relationship_id, false))} />
      </View>
    </Card>
  );
  const cancel = (key: string, label: string, link: CoachingLink) => (
    <Button key={key} title={`${label} · ${t('common.cancel')}`} variant="secondary" size="sm" loading={busy} onPress={() => void run(() => endCoaching(link.relationship_id))} />
  );

  const items: ReactNode[] = [];
  // Sens 1 : cette personne me coache.
  if (asStudent?.status === 'active') {
    items.push(<Button key="my-coach" title={t('coach.myCoach')} icon={UserCheck} variant="outline" size="sm" onPress={() => router.push('/coaching')} />);
  } else if (asStudent?.status === 'pending') {
    items.push(asStudent.initiated_by_me ? cancel('request-pending', t('coach.requestPending'), asStudent) : incoming('invited', t('coach.invitedYou', { name: displayName }), asStudent));
  } else if (isCoach && coach?.accepting_students) {
    items.push(<Button key="request" title={t('coach.requestCoaching')} icon={UserCheck} variant="outline" size="sm" onPress={() => setSheet('request')} />);
  }
  // Sens 2 : je coache cette personne (possible même si elle est coach elle aussi).
  if (asCoach?.status === 'active') {
    items.push(<Button key="my-student" title={t('coach.myStudent')} icon={GraduationCap} variant="outline" size="sm" onPress={() => router.push(`/coach/student/${profileId}`)} />);
  } else if (asCoach?.status === 'pending') {
    items.push(asCoach.initiated_by_me ? cancel('invite-pending', t('coach.invitePending'), asCoach) : incoming('requested', t('coach.requestedYou', { name: displayName }), asCoach));
  } else if (me.data?.is_coach) {
    items.push(<Button key="invite" title={t('coach.invite')} icon={GraduationCap} variant="outline" size="sm" onPress={() => setSheet('invite')} />);
  }
  if (items.length === 0) return null;

  return (
    <>
      {items}
      <Sheet visible={sheet !== null} onClose={() => setSheet(null)} title={sheet === 'request' ? t('coach.requestCoaching') : t('coach.invite')}>
        <View style={styles.sheet}>
          <TextField label={`${t('coach.requestMessage')} (${t('common.optional')})`} value={message} onChangeText={setMessage} multiline maxLength={500} />
          <Button
            title={t('common.confirm')}
            fullWidth
            loading={busy}
            onPress={async () => {
              if (sheet === 'request') await run(() => requestCoaching(profileId, message), t('coach.requestSent'));
              else {
                const ok = await confirm({ title: t('coach.invite'), message: displayName, confirmLabel: t('common.confirm'), cancelLabel: t('common.cancel') });
                if (ok) await run(() => inviteStudent(profileId, message), t('coach.inviteSent'));
              }
            }}
          />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  incoming: { width: '100%', gap: 10 },
  sheet: { paddingHorizontal: 20, paddingBottom: 12, gap: 14 },
});
