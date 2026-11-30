/**
 * Mises à jour à distance (EAS Update) du code JavaScript.
 * Au démarrage d'un build installé, l'app vérifie si une nouvelle version a été
 * publiée sur son canal (« preview » pour les tests, « production » pour les
 * stores) ; si oui, elle la télécharge et redémarre aussitôt dessus. Seulement au
 * démarrage : jamais d'interruption en cours d'utilisation. La séance en cours
 * étant sauvegardée sur l'appareil, rien n'est perdu. Inactif en développement.
 */
import * as Updates from 'expo-updates';
import { useEffect } from 'react';

export function useOtaUpdates() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let cancelled = false;
    (async () => {
      try {
        const result = await Updates.checkForUpdateAsync();
        if (!result.isAvailable || cancelled) return;
        await Updates.fetchUpdateAsync();
        if (!cancelled) await Updates.reloadAsync();
      } catch {
        // Hors-ligne ou service indisponible : la version installée continue de fonctionner.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
}
