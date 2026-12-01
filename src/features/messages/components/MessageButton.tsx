/** Bouton « Message » d'un profil : affiché seulement si le serveur autorise l'envoi. */
import { router } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { IconButton, toast } from '@/components/ui';
import { errorKey } from '@/lib/errors';

import { startConversation } from '../api';
import { useCanMessage } from '../hooks';

export function MessageButton({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const allowed = useCanMessage(userId);
  const [opening, setOpening] = useState(false);
  if (!allowed.data) return null;

  const open = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const conversationId = await startConversation(userId);
      router.push(`/messages/${conversationId}`);
    } catch (error) {
      toast.error(t(errorKey(error)));
    } finally {
      setOpening(false);
    }
  };

  return <IconButton icon={MessageCircle} variant="filled" accessibilityLabel={t('messages.sendMessage')} onPress={() => void open()} />;
}
