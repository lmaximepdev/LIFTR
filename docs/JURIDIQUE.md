# Points juridiques à faire valider par un professionnel

> ⚠️ LIFTR ne contient **aucun texte juridique validé**. Les conditions d'utilisation et la politique de confidentialité intégrées (`src/content/legal.ts`) sont des **modèles de travail**, signalés comme tels dans l'application. Ce document liste ce qu'un juriste (droit du numérique / RGPD) doit vérifier ou rédiger avant la publication.

---

## 1. Ce qui est déjà en place techniquement

- Consentement aux CGU et à la politique de confidentialité **horodaté et versionné** (`user_consents`) ; changer la version dans `src/constants/legal.ts` redemande l'acceptation.
- Confirmation de l'âge minimum à l'inscription.
- Droits RGPD dans l'application : **accès et portabilité** (export JSON complet), **rectification** (profil, réglages), **effacement** (suppression réelle du compte et des fichiers), réglages de confidentialité par type de donnée.
- Signalement de contenus et d'utilisateurs, blocage, outils de modération.
- Aucun outil publicitaire ni de mesure d'audience tiers dans l'application.
- Aucune donnée inventée en production (les données de démonstration sont limitées à l'environnement local).

## 2. À rédiger ou valider

1. **Identité de l'éditeur** : société, adresse, contact, éventuel délégué à la protection des données. Remplacer l'adresse provisoire `privacy@liftr.app` (`src/constants/legal.ts`).
2. **Politique de confidentialité** : finalités et bases légales (exécution du contrat pour le compte, consentement pour les notifications, intérêt légitime pour la sécurité et la modération), **durées de conservation** (comptes inactifs, signalements, sauvegardes), destinataires.
3. **Sous-traitants et transferts hors UE** : Supabase (hébergement, choisir une région UE), service d'e-mails (SMTP), Expo (relais des notifications push), Apple et Google (services de notification). Vérifier les contrats de sous-traitance (DPA) et les garanties de transfert.
4. **Données de santé** : les séances, et surtout les **mesures corporelles** (poids), peuvent être considérées comme des données de santé (article 9 du RGPD), ce qui exige généralement un **consentement explicite**. Elles sont aujourd'hui facultatives et soumises à un réglage de confidentialité ; faire confirmer si un consentement spécifique est nécessaire.
5. **Âge minimum** : 16 ans par défaut (couvre tous les pays de l'UE). L'âge de consentement numérique varie de 13 à 16 ans selon les pays : à adapter aux pays ciblés.
6. **Conditions d'utilisation** : règles de contenu, licence d'affichage des contenus publiés, responsabilités, suspension de compte, droit applicable.
7. **Règlement sur les services numériques (DSA)** : mécanisme de notification des contenus illicites (présent), motivation des décisions de modération, point de contact, obligations selon la taille de la plateforme.
8. **Coaching** : statut des coachs (professionnels indépendants, LIFTR intermédiaire technique), responsabilités. En France, l'encadrement sportif **contre rémunération** exige un diplôme et une carte professionnelle (Code du sport, art. L212-1) : à intégrer aux conditions et à la vérification des certifications si LIFTR facilite un jour des prestations payantes.
9. **Avertissement santé** : LIFTR ne fournit pas d'avis médical ; rédaction à valider (consulter un médecin avant un programme, en cas de douleur…).
10. **Marque et nom** : vérifier la disponibilité de « LIFTR » (INPI, EUIPO, autres pays ciblés), le nom de domaine et le nom sur les stores. Le logo est une création originale.
11. **Abonnements (futur)** : informations précontractuelles, renouvellement automatique, droit de rétractation, règles de paiement des stores (achats intégrés Apple/Google pour les services numériques ; les services de coaching réalisés par une personne peuvent relever d'un régime différent).
12. **Mentions des stores** : URL publique de la politique de confidentialité, URL de demande de suppression de compte (exigée par Google Play), déclarations « Confidentialité de l'app » (Apple) et « Sécurité des données » (Google) cohérentes avec la politique.
13. **Bilans et photos de bilan** (ajoutés en décembre 2026) : mensurations (tours, masse grasse) et **photos du corps** sont des données particulièrement sensibles. Techniquement : facultatives, privées par défaut, partagées avec un coach uniquement sur action de l'élève (désactivable à tout moment), photos jamais visibles selon l'audience du profil, recompressées sans métadonnées (position GPS retirée), incluses dans l'export et supprimées avec le compte. À faire valider : base légale (consentement explicite ?), information dans la politique de confidentialité, durée de conservation, mention dans les déclarations des stores.
14. **Licence du code source** (décembre 2026) : le fichier `LICENSE` hérité du modèle Expo (licence MIT au nom d'Expo, qui laissait croire que le code de LIFTR était librement réutilisable) a été remplacé par une mention « Tous droits réservés » ; la licence du modèle est conservée dans `THIRD_PARTY_NOTICES.md`. À compléter avec l'identité du titulaire des droits (point 1). Ne choisir une licence libre qu'en connaissance de cause : elle ne peut plus être retirée pour les versions déjà diffusées.
