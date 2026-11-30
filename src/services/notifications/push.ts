/**
 * Notifications PUSH (Expo Push). Le jeton de l'appareil est enregistré côté
 * serveur (RPC register_push_token) ; l'envoi est fait par l'Edge Function
 * push-dispatch selon les préférences de l'utilisateur.
 * Nécessite un appareil physique et un build natif (EAS) avec un projectId.
 */
import Constants from 'expo-constants';
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { rememberPushToken } from '@/features/auth/api';
import { env } from '@/lib/env';
import { supabase } from '@/services/supabase/client';

import { ensureAndroidChannels, requestNotificationPermission } from './local';

export type PushAvailability = 'available' | 'unsupported' | 'missing_project_id';

export function pushAvailability(): PushAvailability {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unsupported';
  return projectId() ? 'available' : 'missing_project_id';
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return env.easProjectId ?? extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

/** Affichage des notifications reçues pendant que l'app est ouverte. */
export function configureForegroundNotifications() {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/**
 * Enregistre l'appareil pour le push. `prompt` = demander l'autorisation si
 * elle n'a jamais été accordée (uniquement suite à une action de l'utilisateur).
 */
export async function registerForPush(prompt: boolean): Promise<'registered' | 'denied' | PushAvailability> {
  const availability = pushAvailability();
  if (availability !== 'available') return availability;
  await ensureAndroidChannels();
  const granted = prompt ? await requestNotificationPermission() : (await Notifications.getPermissionsAsync()).status === 'granted';
  if (!granted) return 'denied';
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
  const { error } = await supabase.rpc('register_push_token', {
    p_token: token,
    p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
    p_device_name: Device.modelName ?? undefined,
    p_app_version: Application.nativeApplicationVersion ?? undefined,
  });
  if (error) throw error;
  rememberPushToken(token);
  return 'registered';
}
