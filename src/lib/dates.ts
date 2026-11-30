import { differenceInCalendarDays, format, formatDistanceToNowStrict, type Locale } from 'date-fns';
import { enUS, fr } from 'date-fns/locale';

export function dateLocale(language: string): Locale {
  return language.startsWith('fr') ? fr : enUS;
}

/** « il y a 5 min », « hier », « 3 mars » : horodatage relatif pour les listes. */
export function relativeTime(iso: string, language: string, now = new Date()): string {
  const date = new Date(iso);
  const locale = dateLocale(language);
  const days = differenceInCalendarDays(now, date);
  if (days === 0) return formatDistanceToNowStrict(date, { addSuffix: true, locale });
  if (days === 1) return language.startsWith('fr') ? 'hier' : 'yesterday';
  if (days < 7) return format(date, 'EEEE', { locale });
  if (date.getFullYear() === now.getFullYear()) return format(date, 'd MMM', { locale });
  return format(date, 'd MMM yyyy', { locale });
}

export function shortDate(iso: string | number, language: string): string {
  return format(new Date(iso), 'd MMM', { locale: dateLocale(language) });
}
