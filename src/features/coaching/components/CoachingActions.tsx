import { router } from 'expo-router';
import { GraduationCap, UserCheck } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button, Sheet, TextField, confirm, toast } from '@/components/ui';
import { useMyProfile } from '@/features/auth/AuthProvider';
import type { ProfilePayload } from '@/features/social/api';
import { errorKey } from '@/lib/errors';

import { endCoaching, inviteStudent, requestCoaching, respondCoaching } from '../api';
import { useInvalidateCoaching } from '../hooks';

interface Props {
  profileId: string;
  displayName: string;
  isCoach: boolean;
  coach: ProfilePayload['coach'];
  coaching: ProfilePayload['coaching'];
}

/**
 * Actions de coaching sur un profil : demander un suivi (si c'est un coach),
 * proposer un coaching (si je suis coach), accepter/refuser, accéder au suivi.
 * Toute relation exige l'accord explicite des deux parties.
 */
export function CoachingActions({ profileId, displayName, isCoach, coach, coaching }: Props) {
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

  if (coaching?.status === 'active') {
    return coaching.role === 'coach' ? (
      <Button title={t('coach.students')} icon={GraduationCap} variant="outline" size="sm" onPress={() => router.push(`/coach/student/${profileId}`)} />
    ) : (
      <Button title={t('coach.myCoach')} icon={UserCheck} variant="outline" size="sm" onPress={() => router.push('/coaching')} />
    );
  }

  if (coaching?.status === 'pending') {
    if (coaching.initiated_by_me) {
      return (
        <Button
          title={`${t('coach.pending')} · ${t('common.cancel')}`}
          variant="secondary"
          size="sm"
          loading={busy}
          onPress={() => void run(() => endCoaching(coaching.relationship_id))}
        />
      );
    }
    return (
      <View style={styles.row}>
        <Button title={t('coach.accept')} size="sm" loading={busy} onPress={() => void run(() => respondCoaching(coaching.relationship_id, true))} />
        <Button title={t('coach.decline')} variant="secondary" size="sm" onPress={() => void run(() => respondCoaching(coaching.relationship_id, false))} />
      </View>
    );
  }

  const canRequest = isCoach && !!coach?.accepting_students;
  const canInvite = !!me.data?.is_coach;
  if (!canRequest && !canInvite) return null;

  return (
    <>
      {canRequest ? <Button title={t('coach.requestCoaching')} icon={GraduationCap} variant="outline" size="sm" onPress={() => setSheet('request')} /> : null}
      {canInvite ? <Button title={t('coach.invite')} icon={GraduationCap} variant="outline" size="sm" onPress={() => setSheet('invite')} /> : null}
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
  sheet: { paddingHorizontal: 20, paddingBottom: 12, gap: 14 },
});
