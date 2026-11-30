import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { STORAGE_KEYS, zustandStorage } from '@/lib/storage';
import type { ReminderSettings } from '@/services/notifications/local';

interface RemindersState extends ReminderSettings {
  update: (patch: Partial<ReminderSettings>) => void;
}

/** Rappels d'entraînement (locaux à l'appareil). */
export const useReminders = create<RemindersState>()(
  persist(
    (set) => ({
      enabled: false,
      weekdays: [1, 3, 5],
      hour: 18,
      minute: 0,
      update: (patch) => set(patch),
    }),
    { name: STORAGE_KEYS.reminders, storage: zustandStorage, version: 1 },
  ),
);
