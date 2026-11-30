/**
 * Notifications LOCALES (sans serveur) : fin du temps de repos quand l'app est
 * en arrière-plan, et rappels d'entraînement planifiés sur l'appareil.
 * Aucune demande d'autorisation intrusive en pleine séance : la fin de repos
 * n'est planifiée que si l'autorisation a déjà été accordée.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

let restNotificationId: string | null = null;

export async function hasNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  if (!current.canAskAgain) return false;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

export async function ensureAndroidChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'LIFTR',
    importance: AndroidImportance.DEFAULT,
    lightColor: '#C5F23A',
  });
  await Notifications.setNotificationChannelAsync('rest-timer', {
    name: 'Chronomètre de repos',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
  });
  await Notifications.setNotificationChannelAsync('reminders', {
    name: "Rappels d'entraînement",
    importance: AndroidImportance.DEFAULT,
  });
}

export async function scheduleRestEnd(seconds: number, title: string, body: string) {
  await cancelRestEnd();
  if (seconds < 5 || !(await hasNotificationPermission())) return;
  restNotificationId = await Notifications.scheduleNotificationAsync({
    content: { title, body, sound: 'default', data: { url: '/workout/active' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.round(seconds), channelId: 'rest-timer' },
  });
}

export async function cancelRestEnd() {
  if (!restNotificationId) return;
  const id = restNotificationId;
  restNotificationId = null;
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
}

const REMINDER_PREFIX = 'liftr-reminder-';

export interface ReminderSettings {
  enabled: boolean;
  /** Jours ISO (1 = lundi … 7 = dimanche). */
  weekdays: number[];
  hour: number;
  minute: number;
}

/** Replanifie les rappels hebdomadaires (remplace les précédents). */
export async function applyTrainingReminders(settings: ReminderSettings, content: { title: string; body: string }) {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(REMINDER_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!settings.enabled || settings.weekdays.length === 0) return;
  for (const isoDay of settings.weekdays) {
    // expo-notifications : 1 = dimanche … 7 = samedi.
    const weekday = (isoDay % 7) + 1;
    await Notifications.scheduleNotificationAsync({
      identifier: `${REMINDER_PREFIX}${isoDay}`,
      content: { title: content.title, body: content.body, data: { url: '/training' } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        weekday,
        hour: settings.hour,
        minute: settings.minute,
        channelId: 'reminders',
      },
    });
  }
}
