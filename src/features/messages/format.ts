/** Heure d'un message : « 18:30 », « Hier 18:30 », « 28 nov. 18:30 » (pur et testé). */
import { format, isSameYear } from 'date-fns';
import type { TFunction } from 'i18next';

import { activityDay } from '@/features/social/workout-summary';
import { dateLocale } from '@/lib/dates';

export function formatMessageTime(iso: string, language: string, t: TFunction, now = new Date()): string {
  const date = new Date(iso);
  const locale = dateLocale(language);
  const time = format(date, 'p', { locale });
  const day = activityDay(iso, now);
  if (day === 'today') return time;
  if (day === 'yesterday') return t('messages.yesterdayAt', { time });
  return `${format(date, isSameYear(date, now) ? 'd MMM' : 'd MMM yyyy', { locale })} ${time}`;
}
