import { useTranslation } from 'react-i18next';

import { ActionSheet, toast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { errorKey } from '@/lib/errors';

import { report, type ReportReason, type ReportTarget } from '../api';

const REASONS: ReportReason[] = [
  'spam', 'harassment', 'hate', 'nudity', 'violence', 'self_harm', 'dangerous_advice', 'impersonation', 'intellectual_property', 'other',
];

/** Signalement d'un contenu (publication, commentaire, profil) à la modération. */
export function ReportSheet({ visible, onClose, targetType, targetId }: { visible: boolean; onClose: () => void; targetType: ReportTarget; targetId: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <ActionSheet
      visible={visible}
      onClose={onClose}
      title={t('report.title')}
      actions={REASONS.map((reason) => ({
        label: t(`report.reasons.${reason}`),
        onPress: async () => {
          try {
            await report(user!.id, targetType, targetId, reason);
            toast.success(t('post.reported'));
          } catch (error) {
            toast.error(t(errorKey(error)));
          }
        },
      }))}
    />
  );
}
