import { useEffect, useState } from 'react';

/** Horloge qui se met à jour à intervalle régulier (chronos, durées). */
export function useNow(intervalMs = 1000, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0); // resynchronise dès l'activation
    const timer = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [intervalMs, enabled]);
  return now;
}

/** Horodatage figé à l'ouverture de l'écran (filtres « 30 derniers jours », états de défi…). */
export function useMountTime(): number {
  const [time] = useState(() => Date.now());
  return time;
}
