/**
 * Versions des documents légaux acceptés à l'inscription (preuve de consentement
 * enregistrée dans `user_consents`). Incrémenter la version déclenche une
 * nouvelle demande d'acceptation.
 * ⚠️ Les textes sont des modèles à faire valider par un professionnel du droit.
 */
export const LEGAL = {
  termsVersion: '2026-11-30',
  privacyVersion: '2026-11-30',
  /** Âge minimum (16 ans par défaut pour couvrir l'ensemble de l'UE ; à valider). */
  minimumAge: 16,
  contactEmail: 'privacy@liftr.app',
} as const;
