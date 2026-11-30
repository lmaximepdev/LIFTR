import { useTranslation } from 'react-i18next';

import { Button, confirm, toast } from '@/components/ui';
import { errorKey } from '@/lib/errors';

import { useFollowMutation } from '../hooks';

interface FollowButtonProps {
  targetId: string;
  name: string;
  state: 'none' | 'pending' | 'accepted';
  followedBy?: boolean;
  size?: 'sm' | 'md';
  onChanged?: () => void;
}

/** Suivre / Abonné / Demandé (compte privé), avec confirmation avant désabonnement. */
export function FollowButton({ targetId, name, state, followedBy, size = 'sm', onChanged }: FollowButtonProps) {
  const { t } = useTranslation();
  const mutation = useFollowMutation();

  const onPress = async () => {
    if (state !== 'none') {
      const ok = await confirm({
        title: state === 'pending' ? t('follow.cancelRequest') : t('follow.unfollowConfirm', { name }),
        confirmLabel: state === 'pending' ? t('follow.cancelRequest') : t('follow.unfollow'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      });
      if (!ok) return;
    }
    mutation.mutate(
      { targetId, follow: state === 'none' },
      { onSuccess: onChanged, onError: (error) => toast.error(t(errorKey(error))) },
    );
  };

  const label =
    state === 'accepted' ? t('follow.following') : state === 'pending' ? t('follow.requested') : followedBy ? t('follow.followBack') : t('follow.follow');
  return (
    <Button
      title={label}
      size={size}
      variant={state === 'none' ? 'primary' : 'secondary'}
      loading={mutation.isPending}
      onPress={() => void onPress()}
    />
  );
}
