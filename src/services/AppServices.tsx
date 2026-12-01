/**
 * Services d'arrière-plan actifs pendant une session connectée :
 * - synchronisation hors-ligne (démarrage, retour du réseau, retour au premier plan) ;
 * - notifications en temps réel (badge du centre d'activité) ;
 * - enregistrement silencieux du jeton push (si déjà autorisé) ;
 * - ouverture de l'écran concerné au toucher d'une notification.
 */
import NetInfo from '@react-native-community/netinfo';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { useMessagesRealtime } from '@/features/messages/hooks';
import { useNotificationsRealtime } from '@/features/notifications/hooks';

import { ensureAndroidChannels } from './notifications/local';
import { configureForegroundNotifications, registerForPush } from './notifications/push';
import { processSyncQueue } from './sync/sync-queue';

function openFromNotification(response: Notifications.NotificationResponse | null) {
  const url = response?.notification.request.content.data?.url;
  if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
}

export function AppServices() {
  useNotificationsRealtime();
  useMessagesRealtime();

  useEffect(() => {
    void processSyncQueue();
    const unsubscribeNet = NetInfo.addEventListener((state) => {
      if (state.isConnected) void processSyncQueue();
    });
    const appState = AppState.addEventListener('change', (status) => {
      if (status === 'active') void processSyncQueue();
    });
    // Nouvel essai périodique (backoff géré par la file).
    const interval = setInterval(() => void processSyncQueue(), 60_000);
    return () => {
      unsubscribeNet();
      appState.remove();
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    configureForegroundNotifications();
    void ensureAndroidChannels();
    void registerForPush(false).catch(() => undefined);
    void Notifications.getLastNotificationResponseAsync().then(openFromNotification);
    const subscription = Notifications.addNotificationResponseReceivedListener(openFromNotification);
    return () => subscription.remove();
  }, []);

  return null;
}
