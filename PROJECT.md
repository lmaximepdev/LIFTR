# LIFTR — Document de projet

> Réseau social de musculation : suivi d'entraînement (type Hevy) + communauté (type Strava) + coaching professionnel (vidéo, programmes).
> Ce document est la source de vérité du projet. Il est mis à jour à chaque étape importante.

---

## 0. REPRISE — où en est le développement ?

> Section à lire en premier pour reprendre le travail (nouvelle session, limite atteinte, etc.).

- **Sauvegarde** : pas de GitHub (choix de l'utilisateur). Commits Git locaux + archives envoyées dans la conversation à chaque jalon : `liftr-source.zip` (code) et `liftr.bundle` (historique Git ; restauration : `git clone liftr.bundle liftr`).
- **Restaurer l'environnement de dev** (si le conteneur a été réinitialisé) :
  1. Restaurer le dépôt depuis la dernière archive, puis `npm install`.
  2. Docker : `dockerd &` puis `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start -x studio,logflare,vector,postgres-meta,supavisor,imgproxy`.
  3. `.env` : copier `.env.example`, renseigner la clé publishable affichée par `npx supabase status`.
  4. `npm run test:integration` (71 tests) et `npx tsc --noEmit`.
  5. Web (captures) : `EXPO_OFFLINE=1 npx expo start --web`.
- **Phase en cours / prochaine action** : voir §6.

## 1. Vision produit

LIFTR réunit dans une seule application :

1. **Le suivi sportif** : séances, séries, charges, chronomètre de repos, records, 1RM estimé, historique, graphiques, routines et programmes.
2. **Le réseau social** : fil d'actualité des abonnements, publications (séances, records, photos, vidéos, texte), likes, commentaires, enregistrements, recherche, classements, challenges.
3. **Le coaching** : profils coach, relations coach/élève consenties des deux côtés, programmes attribués, envoi de vidéos privées et retours horodatés.

Principes : actions fréquentes ultra-rapides (démarrer une séance, valider une série), aucune perte de séance (hors-ligne d'abord), sécurité par défaut (RLS), aucune donnée inventée en production, architecture remplaçable par briques.

---

## 2. Stack technique

| Couche | Choix | Raison |
|---|---|---|
| Mobile | **Expo SDK 58**, React Native 0.88, React 19.3, TypeScript 6 (strict) | Une base de code iOS + Android, mises à jour OTA possibles, build cloud EAS |
| Navigation | **Expo Router** (fichiers dans `src/app/`), `Stack` natif + onglets JS (`expo-router/js-tabs`) avec barre d'onglets personnalisée | Barre d'onglets identique iOS/Android/web, aux couleurs de la marque, testable |
| Données serveur | **TanStack Query v5** (cache, pagination infinie, retry) | Cache, déduplication des requêtes, pagination par curseur |
| État local | **Zustand** + persistance AsyncStorage (via `src/lib/storage.ts`) | Séance en cours et file de synchronisation persistées à chaque modification |
| Formulaires | react-hook-form + **zod** | Validation typée partagée |
| i18n | i18next + expo-localization (FR, EN) | Application internationale dès la v1 |
| Listes | @shopify/flash-list v2 | Fil d'actualité fluide avec beaucoup d'éléments |
| Médias | expo-image (cache, `cacheKey`), expo-image-picker, expo-image-manipulator, expo-video, expo-video-thumbnails, expo-file-system (API `File`) | Modules Expo officiels |
| Graphiques | Composants maison sur react-native-svg | Contrôle total du rendu, léger, cohérent avec la marque |
| Icônes | lucide-react-native | Jeu d'icônes cohérent et moderne |
| Polices | Space Grotesk (titres, chiffres) + Inter (texte) | Identité sportive et lisibilité |
| Back-end | **Supabase** : Postgres 17, Auth, Storage, Realtime, Edge Functions (Deno) | Infrastructure unique au lancement (Free → Pro) |
| Push | expo-notifications + Expo Push API appelée par une Edge Function | Android + iOS, sans serveur dédié |
| Tests | Jest (jest-expo) + Testing Library RN ; tests d'intégration supabase-js contre la stack locale Docker | Tests réels des règles RLS |

---

## 3. Architecture

### 3.1 Séparation des couches

```
src/
  app/            Écrans uniquement (Expo Router). Aucune logique métier.
  components/     Design system (ui/, brand/, charts/) réutilisable.
  features/       Modules métier : auth, profile, training, social, coaching,
                  challenges, notifications, settings. Chaque module expose
                  api.ts (accès données), hooks.ts (React Query), types, composants.
  services/       Intégrations techniques remplaçables :
                    supabase/   client + stockage de session chiffré
                    media/      MediaStorageService (abstraction fournisseur)
                    sync/       file de synchronisation hors-ligne
                    notifications/  push + rappels locaux
  lib/            Utilitaires purs (calculs, formats, erreurs, env, i18n).
  theme/          Jetons de design (couleurs, typo, espacements), thèmes clair/sombre.
supabase/
  migrations/     Schéma SQL versionné (RLS, RPC, triggers, données de référence)
  functions/      Edge Functions : push-dispatch, delete-account
  seed.sql        Données de démonstration — DÉVELOPPEMENT LOCAL UNIQUEMENT
tests/
  unit/           Logique métier pure
  integration/    Scénarios réels contre Supabase local (auth, RLS, storage)
docs/             Guides (Supabase, stores, légal, architecture vidéo)
```

### 3.2 Principes de sécurité

- **RLS activée sur toutes les tables** ; aucune confiance dans les vérifications de l'interface.
- Les fonctions sensibles (helpers RLS, triggers, calculs) sont dans le schéma **`private`**, non exposé par l'API : impossible de les appeler depuis l'application.
- Écritures complexes via **RPC** :
  - `SECURITY INVOKER` quand l'utilisateur écrit ses propres données (la RLS s'applique) : `save_workout`, `save_template`, `save_program`, `create_post`.
  - `SECURITY DEFINER` + contrôles explicites pour les machines à états (relations coach/élève, attribution de programme, revue vidéo, demandes d'abonnement).
- **Privilèges par colonne** : un utilisateur ne peut pas modifier ses compteurs (abonnés, likes), son statut coach, ni la vérification d'une certification.
- Clé `service_role` uniquement dans les Edge Functions (variables d'environnement Supabase), jamais dans l'app.
- Médias privés : buckets privés + **URL signées à durée limitée** ; l'accès à l'URL signée est lui-même soumis à la RLS de `storage.objects`.
- Limitation de débit côté serveur (triggers) : publications, commentaires, abonnements, signalements, vidéos.
- Blocage : masque le contenu dans les deux sens, supprime les abonnements, met fin au coaching.

### 3.3 Modèle de confidentialité

- Compte **public** ou **privé** (privé ⇒ demandes d'abonnement à valider).
- Audience par publication : `public` / `followers` / `private`.
- Réglages par type de donnée : historique des séances, records, mesures corporelles (`public` / `followers` / `private`), comparaisons autorisées ou non, visibilité dans les suggestions.
- Coach : accès uniquement si relation **active** et selon les autorisations données par l'élève (séances, records, mesures).

### 3.4 Données d'entraînement

- Toutes les charges sont stockées en **kg** ; conversion kg/lb à l'affichage et à la saisie.
- Les horodatages sont en `timestamptz` (UTC) + le **fuseau IANA** de la séance (`workouts.timezone`) pour les calculs de jours/semaines locaux.
- Identifiants **UUID générés côté client** ⇒ synchronisation hors-ligne idempotente (rejouer un envoi ne crée jamais de doublon).
- `save_workout(payload)` : enregistrement atomique séance + exercices + séries, calcul des totaux, recalcul des records, progression des challenges, badges.
- **Records** recalculés côté serveur à partir des séries réelles (cohérents même après modification/suppression d'une séance) :
  `max_weight` (charge réellement soulevée), `estimated_1rm` (**estimation** Epley, 1–12 reps, toujours affichée comme estimation), `max_reps`, `max_set_volume`, `max_duration`. Les séries d'échauffement sont exclues.
- **Programmes** : cycle hebdomadaire (jour 1 = lundi … 7 = dimanche), jours absents = repos. L'attribution par un coach crée une **copie personnalisée** pour l'élève (modifiable sans impacter les autres élèves).

### 3.5 Architecture médias (vidéo / photo)

```
Logique métier (features/*)
        │  n'importe que des types neutres : MediaRef { provider, bucket, path }
        ▼
MediaStorageService (services/media/types.ts)   ← interface stable
        │
        ├── SupabaseStorageProvider (implémentation actuelle)
        │      - upload standard (< 6 Mo) ou TUS reprenable (≥ 6 Mo, morceaux de 6 Mo)
        │      - URL signées temporaires, suppression, métadonnées
        └── (futur) BunnyStreamProvider / CloudflareStreamProvider
```

- En base : table `media_assets` (fournisseur, bucket, chemin, type, taille, durée, dimensions, statut). **Aucun fichier en base**.
- `register_media()` vérifie côté serveur que le fichier existe réellement dans le stockage, appartient à l'utilisateur et respecte les limites ; la taille et le type MIME viennent du serveur, pas du client.
- Limites configurables (`src/constants/media.ts` + limites des buckets côté serveur) : vidéo coach 50 Mo / 90 s par défaut (plafond 50 Mo du plan Supabase Free).

### 3.6 Fil d'actualité et évolutivité

- Fil servi par une RPC `get_home_feed(curseur)` : pagination par curseur `(created_at, id)`, 20 éléments par page, index dédiés. Le classement peut évoluer côté serveur sans mise à jour de l'app (fan-out en lecture aujourd'hui ; table `feed_items` en fan-out à l'écriture ou service de ranking plus tard).
- Compteurs dénormalisés (likes, commentaires, abonnés, séances) maintenus par triggers.
- Recherche : index trigram (pseudo, nom, insensible aux accents) + plein texte sur les publications.

### 3.7 Notifications

- Table `notifications` alimentée par triggers (abonnement, like, commentaire, coaching, programme, vidéo, challenge, badge, record d'un ami). Déduplication (un like répété ne renotifie pas, les commentaires vidéo d'un coach sont regroupés).
- Push : trigger → `pg_net` → Edge Function `push-dispatch` → Expo Push API, en respectant les préférences par catégorie. Si les secrets ne sont pas configurés, rien n'est envoyé (aucune erreur).
- Rappels d'entraînement : notifications **locales** planifiées sur l'appareil (jours + heure configurables).
- Temps réel : Supabase Realtime sur `notifications` (badge) et `video_comments`.

### 3.8 Hors-ligne

- Séance en cours : store Zustand persisté à **chaque** modification (survit à la fermeture de l'app, chronomètre de repos basé sur un horodatage de fin).
- Séance terminée hors-ligne : placée dans une **file de synchronisation** persistée, rejouée au retour du réseau / au retour au premier plan, avec backoff exponentiel. Idempotente grâce aux UUID client.

### 3.9 Monétisation (préparée, non active)

- Table `subscriptions` (plan `premium` / `coach_pro`, fournisseur `stripe` / `apple` / `google` / `manual`), écrite uniquement par le serveur (webhooks futurs).
- Hook `useEntitlements()` côté app. **Aucune fonctionnalité n'est bloquée** aujourd'hui.

---

## 4. Navigation

```
(auth)        welcome · sign-in · sign-up · forgot-password · reset-password
onboarding    pseudo/nom, unités, confidentialité
(tabs)        Accueil (fil) · Explorer · Entraînement · Activité · Profil
Écrans empilés :
  workout/active (séance en cours, plein écran) · workout/finish · workout/[id]
  history · exercises (bibliothèque / sélection) · exercise/[id] · exercise/new
  routines/[id] · routines/edit · programs · programs/[id] · programs/edit
  records · stats
  post/new · post/[id] (commentaires)
  user/[username] · user/[username]/connections · compare/[username]
  coach/* (tableau de bord, élèves, demandes, profil coach) · coaching/* (mon coach, envoyer une vidéo)
  video/[id] (lecteur + commentaires horodatés)
  challenges · challenges/[id] · leaderboard
  settings/* (compte, confidentialité, notifications, unités/thème, bloqués, données)
  legal/terms · legal/privacy
```

---

## 5. Décisions techniques (journal)

| # | Décision | Justification |
|---|---|---|
| D1 | Expo SDK 58 (dernier stable) | Compatible avec Expo Go actuel des stores |
| D2 | Onglets JS personnalisés plutôt que `NativeTabs` | Identité visuelle identique sur toutes les plateformes, testable sur web |
| D3 | Groupes musculaires = enum Postgres + tableau `secondary_muscles` (au lieu d'une table `exercise_muscles`) | Plus simple, typé, indexable (GIN) ; même expressivité |
| D4 | Réponses aux commentaires = `comments.parent_id` (au lieu d'une table `comment_replies`) | Un seul modèle, un niveau d'imbrication comme Instagram |
| D5 | Attribution de programme = copie personnalisée | Modifier le programme d'un élève n'affecte pas les autres |
| D6 | Calcul des records côté serveur, recalcul complet par exercice | Cohérence garantie après modification/suppression |
| D7 | 1RM estimé : formule d'Epley, uniquement 1 à 12 répétitions | Au-delà, l'estimation n'est pas fiable |
| D8 | Bibliothèque d'exercices = données de référence dans une migration (pas dans le seed) | Nécessaire en production ; seed réservé aux démos locales |
| D9 | Illustrations d'exercices : schéma anatomique vectoriel original (groupes musculaires) | Aucune image protégée ; vidéos/illustrations réelles ajoutables via `exercises.media_path` |
| D10 | Fichiers médias privés + URL signées 1 h | Accès révoqué dès la fin d'une relation coach (plus de nouvelle URL) |
| D11 | Session Supabase chiffrée (clé AES dans SecureStore) | Jetons non lisibles en clair sur l'appareil |
| D12 | Défi « régularité » = N séances/semaine pendant X semaines (pas de série quotidienne) | Ne pas pousser à s'entraîner sans repos |
| D13 | Pas de connexion Apple/Google tant que les identifiants ne sont pas fournis | Ne pas afficher de bouton non fonctionnel |

---

## 6. Avancement

| Phase | Contenu | Statut |
|---|---|---|
| 1 | Analyse, architecture, stack locale de test | ✅ |
| 1b | Schéma SQL (9 migrations), RLS, RPC, Edge Functions + 71 tests d'intégration | ✅ |
| 2 | Fondations Expo : design system, logo, i18n FR/EN, auth complète, onboarding, navigation | ✅ (profil/réglages : en cours) |
| 3 | Suivi sportif : séance en cours hors-ligne, sélecteur, fin de séance + file de synchro, détail, historique filtré, fiche exercice (schéma musculaire, graphiques, records), statistiques, routines, programmes | ✅ (testé de bout en bout dans le navigateur) |
| 4 | Réseau social | ⏳ |
| 5 | Coaching & vidéo | ⏳ (back-end + service média prêts) |
| 6 | Challenges, badges, notifications push | ⏳ (back-end prêt) |
| 7 | Audit, bundles iOS/Android, documentation, stores | ⏳ |

### 6.1 Prochaine action
Écrans Profil (le mien + public) et Réglages (compte, confidentialité, notifications, données RGPD), puis phase 4 (fil, publications, commentaires, Explorer).

### 6.2 Vérifié réellement
- Inscription via l'interface (pseudo vérifié en direct) → onboarding → onglets.
- Séance complète via l'interface : démarrer, ajouter un exercice (recherche sans accents), saisir/valider des séries, chrono de repos, terminer, enregistrement serveur, détail.
- Back-end : 71 tests d'intégration (RLS, vidéo coach autorisée/refusée, RGPD, records, challenges).

## 7. Problèmes connus / limites

- `docs.expo.dev`, `api.expo.dev` et `ghcr.io` (stockage des images) ne sont pas joignables depuis l'environnement de développement cloud : installation en mode `EXPO_OFFLINE=1`, images Supabase tirées depuis Docker Hub (`SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io`).
- Pas de simulateur iOS/Android dans l'environnement cloud : vérification par compilation des bundles iOS/Android (`expo export`), tests Jest, et rendu web.

---

## 8. Éléments nécessitant une validation professionnelle

- Conditions générales d'utilisation et politique de confidentialité : **modèles à faire valider par un juriste** (RGPD, âge minimum par pays, transferts hors UE, hébergeur).
- Âge minimum (16 ans par défaut, configurable) à confirmer selon les pays ciblés.
- Toute communication santé : LIFTR ne fournit aucun avis médical.
