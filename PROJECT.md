# LIFTR — Document de projet

> Réseau social de musculation : suivi d'entraînement (type Hevy) + communauté (type Strava) + coaching professionnel (vidéo, programmes).
> Ce document est la source de vérité du projet. Il est mis à jour à chaque étape importante.

---

## 0. REPRISE — où en est le développement ?

> Section à lire en premier pour reprendre le travail (nouvelle session, limite atteinte, etc.).

- **Sauvegarde** : dépôt GitHub **public** (choix de l'utilisateur, 13/12/2026) https://github.com/lmaximepdev/LIFTR (branche `main`), mis à jour (`git push`) après chaque série de changements. Historique réécrit le 13/12/2026 avant le premier envoi (adresse e-mail de l'auteur remplacée par l'adresse anonyme GitHub, contenu identique) : expo.dev affiche les anciens identifiants de commit (build 1 `2ffc5cb` = `a79ec30`, build 4 `b4c12da` = `238b9a9`). En plus, archive `liftr.zip` envoyée dans la conversation à chaque jalon : dossier `liftr` complet avec son historique Git (relié au dépôt GitHub), à extraire tel quel ; copie de l'utilisateur sur son PC : `APPLI CLAUDE\liftr`. Anciennes archives (jusqu'au 04/12/2026) : `liftr-source.zip` + `liftr.bundle` (`git clone liftr.bundle liftr`).
- **Restaurer l'environnement de dev** (si le conteneur a été réinitialisé) :
  1. Cloner le dépôt (`git clone https://github.com/lmaximepdev/LIFTR.git liftr`) ou le restaurer depuis la dernière archive, puis `npm install`.
  2. Docker : `dockerd &` puis `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start -x studio,logflare,vector,postgres-meta,supavisor,imgproxy`.
  3. `.env` : copier `.env.example`, renseigner la clé publishable affichée par `npx supabase status`.
  4. `npm test` (105 tests unitaires/composants), `npm run test:integration` (105 tests), `npx tsc --noEmit`, `npx eslint .`, `npm run export:check` (bundles iOS + Android).
  5. Web (captures) : `EXPO_OFFLINE=1 npx expo start --web` ; données de démo : `npm run db:seed-dev` (connexion `demo@liftr.local` / `Demo-liftr-2026!`).
- **État** : les 7 phases sont livrées (voir §6). **Back-end hébergé déployé et vérifié** : projet Supabase « LIFTR » (réf. `vhvddeccwpljpsympdrq`, région eu-west-1) — 20 migrations, fonctions `delete-account` et `push-dispatch`, secrets push (fonction + Vault), auth (`liftr://`, confirmation e-mail désactivée pour la phase de test). Vérification : `scripts/smoke-remote.mjs` (44/44 au 04/12/2026, dont séries détaillées, durée et photo de bilan ; bibliothèque de 201 exercices, entraînement, échauffement hors totaux, pause hors durée, RPE lu par le coach, social, confidentialité, stockage, vidéo coach, programme pour un élève, bilans partagés, messages texte et vocaux, arrêt du coaching, suppression des comptes). Le jeton Supabase de l'utilisateur (7 jours) est un « network secret » de l'environnement cloud, injecté par le proxy pour `api.supabase.com`.
- **EAS** : projet Expo `@lmaximepdev/liftr` (projectId dans `app.json`), variables `EXPO_PUBLIC_SUPABASE_*` créées sur EAS pour development/preview/production, keystore Android géré par EAS. Jeton Expo de l'utilisateur = « network secret » pour `api.expo.dev` (commandes : `EXPO_TOKEN=proxy-injected npx eas-cli@latest …`).
- **Test sur téléphones** : 2 Android → APK du profil `preview`. **Build 1 réussi** (30/11/2026, commit `a79ec30`, build EAS `4f859843-2764-4e78-8e52-52652b8c2ce2`) : variables Supabase hébergées confirmées dans le journal de build, expo-doctor 20/20, Gradle OK. Lien envoyé à l'utilisateur. Push Android : nécessite Firebase (FCM), pas encore configuré.
- **Version à installer** : build 4 (1.1.0), lien ci-dessous (§6.3) ; il remplace le build 3 sans désinstaller.
- **En attente** : retours de test sur les téléphones.
- **Audit Supabase (advisors)** : sécurité → seuls avertissements = fonctions SECURITY DEFINER appelables (voulu : machines à états avec contrôles explicites, testées ; `is_username_available` ouverte aux visiteurs pour l'inscription). Performance → index des clés étrangères ajoutés (migration 11) ; reste 3 tables avec plusieurs politiques permissives (optimisation possible, comportement validé).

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
| Tests | Jest (jest-expo) + Testing Library RN 14 ; tests d'intégration supabase-js contre la stack locale Docker | Tests réels des règles RLS et du stockage |
| Qualité | ESLint (`eslint-config-expo`, règles du React Compiler), TypeScript strict | Code compatible avec l'optimisation automatique du React Compiler |
| Builds | EAS Build / Submit (`eas.json` : development, preview, production) + `expo-dev-client` | Builds cloud sans Mac, push testables en build de développement |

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
  data/           Source des données de référence (exercices, badges)
scripts/          seed-dev.mjs (démo LOCALE uniquement), generate-icons.cjs, generate-reference-data.mjs
tests/
  unit/           Logique métier pure + composants
  integration/    Scénarios réels contre Supabase local (auth, RLS, storage, TUS)
docs/             DEPLOIEMENT-SUPABASE, STORES, SECURITE, JURIDIQUE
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
| D14 | iPhone uniquement en v1 (`supportsTablet: false`) | Interface pensée pour le téléphone ; pas de captures iPad exigées ; l'app reste installable sur iPad |
| D15 | Écrans d'édition initialisés une seule fois avec les données chargées (composant parent qui charge, éditeur enfant monté avec les valeurs initiales) | Un rafraîchissement en arrière-plan n'écrase jamais la saisie ; conforme aux règles du React Compiler |
| D16 | Upload TUS : un 409 à la création = fichier déjà présent, considéré comme envoyé | Rejouer une publication interrompue ne boucle jamais (vérifié contre le vrai stockage) |
| D17 | Numéros de build gérés par EAS (`appVersionSource: remote`) | Pas d'oubli d'incrément ; seule `version` est modifiée à la main |
| D18 | Permissions Android minimales : localisation, superposition d'écran et écriture du stockage bloquées | Moins de permissions = validation Google Play plus simple et meilleure confiance |
| D19 | Privilèges de l'API accordés explicitement par migration (générés depuis la base de référence) | Les nouveaux projets Supabase n'exposent plus rien par défaut ; schéma identique partout |
| D20 | Déploiement sans mot de passe de base : migrations via l'API Management (`database/query`, enregistrées dans `supabase_migrations`, script `scripts/build-migration-query.cjs`), fonctions via `supabase functions deploy --use-api` | Fonctionne depuis un environnement sans accès Postgres direct ; jeton à durée limitée |
| D22 | Messagerie : conversations à deux, règles d'envoi côté serveur, réglage « messages_from » (défaut : mes abonnements), pas de notification dans l'Activité (badge dédié dans l'Accueil) | Anti-spam par défaut, coach/élève toujours joignables ; push des messages à ajouter avec Firebase |
| D21 | Confirmation e-mail désactivée pendant les tests | Sans SMTP, Supabase n'envoie des e-mails qu'à l'équipe ; à réactiver avec un SMTP avant le lancement |
| D23 | Coaching dans les deux sens : relations indépendantes par sens (`coaching_links`), plusieurs coachs possibles ; arrêter d'être coach = déclencheur serveur qui termine les suivis | L'interface ne doit jamais supposer « un seul coach » ; l'accès aux données des élèves dépend uniquement des relations actives |
| D24 | Programmes d'élèves créés directement pour l'élève (`create_program_for_student`), gérés uniquement dans l'espace coach | Pas de modèle parasite dans « Mes programmes » ; copie d'un modèle toujours possible |
| D25 | Échauffement = exercice marqué `is_warmup`, séries forcées en `warmup` par le serveur | Toutes les règles existantes (volume, records, stats, challenges) excluent déjà les séries d'échauffement : aucune logique dupliquée |
| D26 | Bibliothèque v2 générée par script (validation des enums, doublons, textes) dans une migration séparée ; colonne `discipline` contrôlée | Ne jamais modifier une migration déjà appliquée sur l'hébergé |
| D27 | Règle EAS Update : republier une mise à jour publiée pendant qu'un build est en cours | Le bundle intégré au build est plus récent et l'emporte |
| D29 | Cibles par série en JSON validé par une fonction SQL immuable (`private.valid_set_targets`) plutôt qu'une table de séries | Peu de lignes, lecture en un seul appel, mêmes bornes que les colonnes ; compatibilité : la 1re série reste dans les colonnes historiques |
| D30 | Photos de bilan : table + bucket privé, accès réservé au coach avec partage (pas `can_view_body_metrics`, qui inclut l'audience) | Les photos du corps sont plus sensibles que les mesures |
| D28 | Schéma musculaire : bibliothèque MIT `react-native-body-highlighter` (version figée) plutôt qu'un dessin maison ou de la 3D | Clair et précis, sans module natif ; couleurs imposées par zone pour respecter le thème |
| D31 | Code propriétaire « tous droits réservés » (le `LICENSE` MIT du modèle Expo est conservé dans `THIRD_PARTY_NOTICES.md`) ; dépôt GitHub public au choix de l'utilisateur : aucune clé secrète dans tout l'historique (vérifié), adresse e-mail masquée, pas de nom de testeur ni de lien d'APK dans la version courante | Application commerciale : une licence libre publiée ne peut plus être retirée pour les versions diffusées |

---

## 6. Avancement

| Phase | Contenu | Statut |
|---|---|---|
| 1 | Analyse, architecture, stack locale de test | ✅ |
| 1b | Schéma SQL (20 migrations), RLS, RPC, Edge Functions | ✅ |
| 2 | Fondations : design system, logo, i18n FR/EN, auth complète, onboarding, navigation, profil, réglages (compte, préférences, confidentialité, notifications, données RGPD) | ✅ |
| 3 | Suivi sportif : séance en cours hors-ligne, sélecteur, fin de séance + file de synchro, détail, historique filtré, fiche exercice (schéma musculaire, graphiques, records), statistiques, routines, programmes | ✅ |
| 4 | Social : fil, publications (séance, photo, vidéo, texte), likes, commentaires et réponses, enregistrements, Explorer, recherche, profils publics, comptes privés, comparaison consentie, centre d'activité | ✅ |
| 5 | Coaching : profil coach et certifications, demandes/invitations, partage choisi par l'élève, programmes attribués, vidéos privées avec retours horodatés | ✅ |
| 6 | Challenges (officiels + amis), classements, badges, notifications temps réel et push, rappels locaux | ✅ |
| 7 | Tests unitaires/composants, test TUS réel, ESLint, bundles iOS/Android, icônes, EAS, documentation, préparation stores | ✅ |

### 6.1 Prochaines actions (porteur du projet)
1. Créer le projet Supabase hébergé et déployer (`docs/DEPLOIEMENT-SUPABASE.md`).
2. Créer les comptes expo.dev, Apple Developer, Google Play, Firebase ; `eas init` ; builds `development` pour tester sur téléphone, notamment les notifications push (`docs/STORES.md`).
3. Faire valider les textes juridiques et fournir les URL publiques (confidentialité, assistance, demande de suppression) (`docs/JURIDIQUE.md`).

### 6.2 Vérifié réellement
- **Navigateur (Playwright)** : inscription (pseudo vérifié en direct), onboarding, séance complète (saisie, chrono, fin, enregistrement serveur), publication via la file de synchronisation, fil, profil public, comparaison, centre d'activité, « Mon coach », challenges, classement, statistiques ; éditeurs pré-remplis (profil, programme, profil coach) après la refonte de la phase 7.
- **Back-end** : 93 tests d'intégration (RLS, messagerie texte et vocale, RPE lu par le coach, vidéo coach autorisée/refusée, RGPD, records, challenges, upload reprenable réel de 7 Mo avec reprise).
- **Logique et composants** : 80 tests unitaires (calculs, médias, résumé de séance, messagerie, reps, RPE, séance en cours, file hors-ligne, client TUS, erreurs, composants).
- **Compilation** : bundles Hermes iOS et Android générés (`expo export`) ; aucune clé secrète dans les bundles.
- **Chaîne push** jusqu'à la fonction `push-dispatch` (préférences respectées) ; la livraison finale sur un téléphone n'est pas testable sans build natif et comptes Apple/Google.

## 6.3 Retours de test (téléphones Android du porteur du projet)

| # | Retour | Statut |
|---|---|---|
| 1 | Pouvoir publier directement depuis l'onglet « Publications » de son profil, même sans publication | ✅ Bouton « Nouvelle publication » sur son propre profil ; onglet « Séances » vide → « Démarrer une séance libre » |
| 2 | Photo de publication coupée, impossible de la voir en entier (et espace vide sous l'image) | ✅ Mise en page des médias à dimensions explicites (plus de flexWrap + aspectRatio), proportions réelles de l'image chargée, recadrage limité au-delà du 3:4 ; toucher = visionneuse plein écran (photos entières, vidéos des publications enfin lisibles) ; 5 tests unitaires |
| 3 | En écrivant la bio (profil), le texte saisi est caché par le clavier | ✅ `react-native-keyboard-controller` : champs toujours visibles au-dessus du clavier (Screen, séance en cours, commentaires, vidéo coach, connexion) ; nécessaire car Android affiche l'app bord à bord |
| 4 | Vidéo publiée impossible à lire (comme les photos) | ✅ **Validé sur téléphone par l'utilisateur (build 3 + mise à jour)** — lecteur plein écran (build 3) ; rendu vidéo fiabilisé sur Android (TextureView) livré par la **1re mise à jour à distance** (groupe EAS Update `c956debf-283b-43c0-957b-433b765c2492`, canal `preview`, runtime 1.0.0 ; bundle vérifié : serveur hébergé, aucune clé secrète) |
| 5 | Publication de séance trop détaillée : s'inspirer de Strava (résumé dans le fil, détail au toucher) | ✅ En-tête « 28 novembre 2026 à 18:27 · Musculation », titre en grand, légende, chiffres clés Durée / Volume / Records, record le plus marquant mis en avant (progression ▲), exercices sur une ligne ; toucher → détail de la publication avec la séance complète (exercices, séries, records) puis commentaires. Notes personnelles visibles par l'auteur seulement. Livré par mise à jour à distance (groupe `6ab14747-df2a-4cd0-8542-99c62abd8845`, bundle vérifié) |
| 6 | Un coach ne peut plus modifier un programme après l'avoir attribué | ✅ Cause : la liste « Programmes » du coach n'affichait que le **modèle** ; la copie attribuée à l'élève (celle qu'il faut modifier) était invisible → le coach modifiait le modèle sans effet pour l'élève. Ajouts : section « Programmes de mes élèves », bouton « Modifier le programme » visible (plus seulement dans ⋯) avec « Attribué à … », sur le modèle la liste des élèves avec lien vers leur programme. Test d'intégration : modification par le coach visible par l'élève + notification, l'élève ne peut pas réécrire |
| 7 | Pouvoir échanger des messages entre utilisateurs (pas seulement coach/élève) | ✅ Messagerie privée : migration `20261201100000_messaging` (conversations à deux, messages, lectures), règles serveur (jamais entre comptes bloqués ; coach ↔ élève toujours ; sinon réglage du destinataire : tout le monde / mes abonnements (défaut) / personne ; réponse toujours possible à qui nous a écrit), 30 messages/min, temps réel, export RGPD. Écrans boîte de réception et conversation, bouton message sur les profils, icône avec non-lus dans l'Accueil, réglage dans Confidentialité. 11 tests d'intégration + 4 unitaires + test de bout en bout hébergé |
| 8 | Bouton « Nouvelle publication » du profil trop discret (noir sur noir) | ✅ Nouvelle variante de bouton « teintée » : fond légèrement vert, texte et contour d'accent |
| 9 | Pouvoir modifier ses publications (texte, description, titre de séance) | ✅ « Modifier la publication » dans le menu ⋯ de ses publications : titre de la séance, description / texte, audience ; mention « modifié » si le texte change. Le serveur n'autorise que ces champs à l'auteur (test d'intégration : un abonné ne peut rien modifier, compteurs protégés). Photos, vidéos et séries non modifiables ici |
| 10 | Texte « Écris ton premier message » affiché en miroir (Android) | ✅ La liste inversée de la conversation remet déjà ce texte à l'endroit (sur Android elle inverse les deux axes) ; un `scaleY: -1` ajouté en trop créait l'effet miroir. Supprimé ; vérifié sur le web et dans le code de React Native |
| 11 | Programmes : le coach ne peut mettre qu'une fourchette de reps (min–max), il veut un nombre unique | ✅ Un seul champ « Reps » par défaut (nouvel exercice : 3 × 10), lien « Mettre une fourchette » pour min–max ; fourchettes existantes conservées ; validation max ≥ min ; 4 tests unitaires |
| 12 | Pouvoir envoyer des messages vocaux en message privé | ✅ Migration `20261201110000_voice_messages` : messages `kind` texte/vocal, bucket privé `message-audio` ({expéditeur}/{conversation}/{message}), écoute réservée aux 2 membres (URL signées), dépôt seulement par un membre autorisé à écrire, contrôle serveur du propriétaire/emplacement/existence du fichier, 2 min max, aperçu « 🎤 0:12 », export RGPD, suppression avec le compte (delete-account redéployée). App : expo-audio (AAC mono 64 kb/s), bouton micro quand le champ est vide, barre d'enregistrement (annuler / envoyer, arrêt auto à 2 min), bulle lecture/pause avec progression. **Nécessite la version 4** (module natif) : version de l'app passée à 1.1.0 pour que les mises à jour à distance ne visent plus la version 3. Tests : 5 d'intégration + unitaires + bout en bout hébergé (aucun fichier restant après suppression) |
| 13 | Pouvoir noter son ressenti (RPE 0–10) à la fin de chaque série, pour que le coach adapte la semaine suivante | ✅ Migration `20261201120000_set_rpe_zero_to_ten` (contrainte 0–10 au lieu de 1–10, la colonne `rpe` existait déjà). App : quand on valide une série, feuille « Ressenti de la série » (0 à 10, explication « RPE 8 · environ 2 répétitions en réserve », 10 = effort maximal) ; Enregistrer, Passer, ou « Ne plus demander » (réactivable dans Préférences → « Demander le ressenti (RPE) ») ; la valeur s'affiche sous la série et se modifie d'un toucher (« + RPE » si vide). Le RPE de chaque série apparaît dans le détail de la séance, côté élève et côté coach (si l'élève partage ses séances). Tests : unitaires (libellés), intégration (0 et 8,5 acceptés, 11 refusé ; le coach lit le RPE, un inconnu non, plus rien si l'élève retire le partage), bout en bout hébergé. Livré par mise à jour à distance sur la version 4 (1.1.0) |
| 14 | Pouvoir modifier son espace coach et supprimer son profil coach | ✅ « Ne plus être coach » dans le profil coach (confirmation). Serveur : `delete_coach_profile` + déclencheur sur `coach_profiles` (même par l'API) → suivis en cours terminés, demandes en attente retirées, accès aux données des élèves coupé ; les programmes attribués restent chez les élèves ; le sens « élève » du même compte n'est pas touché. Test d'intégration + bout en bout hébergé |
| 15 | Liberté coach/élève : un coach peut devenir élève (y compris de son propre élève), relations dans les deux sens | ✅ Le schéma l'autorisait (paire unique par sens) mais l'interface n'affichait qu'une relation. `get_profile` expose `coaching_links` (je coache / on me coache) ; le profil affiche les deux sens indépendamment (demander un suivi, proposer un suivi, accepter/refuser, « Mon coach », « Mon élève »). « Mon coach » gère plusieurs coachs (sélecteur) ; la vidéo part au coach choisi. Test d'intégration (A coach de B et B coach de A simultanément) |
| 16 | Onglet Bilan (tour de taille, bras, poids…) avec courbes automatiques, accessible au coach et à l'élève | ✅ Migration `20261202100000_coaching_v2` : `body_measurements` + masse grasse, 8 tours, note (bornes serveur, au moins une valeur, un bilan par jour). Écrans Bilans (courbe par mesure, évolution depuis le début, historique) et saisie ; onglet Bilan dans « Mon coach » et dans la fiche élève du coach (visible seulement si l'élève partage ses bilans, partage en un geste) ; raccourci « Bilans » dans Entraînement. Tests : unitaires + intégration (coach sans partage = rien, inconnu = rien, coach ne peut pas écrire) + hébergé |
| 17 | Programmes des élèves mélangés aux programmes du coach dans Entraînement | ✅ `create_program_for_student` : programme créé directement pour un élève (aucun modèle chez le coach). Fiche élève en onglets Programme / Bilan / Séances / Vidéos avec « Créer un programme pour cet élève » ou « Partir d'un de mes programmes » (copie). La liste Programmes d'Entraînement n'affiche plus que mes programmes et ceux de mes coachs. Modifier/supprimer le programme d'un élève ne touche ni les modèles ni les autres élèves (tests) |
| 18 | Valider une séance ne change rien à la semaine | ✅ Bandeau L M M J V S D : jours prévus, jours réalisés (✓, fond accent), aujourd'hui entouré ; séances du serveur + hors-ligne en attente ; « Séance du jour validée » + « Refaire la séance » ; bandeau affiché aussi sans programme. En attente de la photo annoncée par l'utilisateur pour ajuster |
| 19 | Un onglet/option Échauffement, noté à part sans se mélanger à la séance | ✅ Migration `20261202110000_warmup` : `is_warmup` sur exercices de séance, routine et programme ; le serveur force leurs séries en « warmup » → exclues du volume, des records, des stats, des challenges ; totaux de séance (séries, reps, exercices, muscles) sans l'échauffement. App : bloc « Échauffement · hors stats » au-dessus de la séance, « Ajouter un échauffement », déplacement entre blocs, charge facultative, pas de RPE, exclu de la barre d'avancement et du résumé publié, affiché à part dans le détail ; routines et programmes (coach) peuvent prescrire un échauffement. Tests intégration + unitaires + hébergé |
| 20 | Barre de progression en % pendant la séance | ✅ Barre sous le chrono : séries validées / prévues, « 56 % », verte avec ✓ à 100 % ; accessible (progressbar) ; tests unitaires |
| 21 | Exercices d'aérobie/cardio et toutes les disciplines du fitness | ✅ 110 nouveaux exercices FR/EN (total 201) : cardio/aérobie (tapis, elliptique, escalier, air bike, ski-erg, step, natation, boxe, corde…), poids du corps, cross-training, kettlebell, haltérophilie, pliométrie, gainage, mobilité/activation/étirements, compléments de musculation. Colonne `discipline` + filtres dans la bibliothèque ; cardio saisi en minutes. Migration générée (`scripts/generate-exercise-library-v2.mjs`). Limite : pas encore de distance (course, vélo, rameur) |
| 22 | Mannequin des muscles invisible en thème clair | ✅ Silhouette blanche sur carte blanche : couleurs dédiées `bodySilhouette` / `muscleSecondary` par thème (vérifié en clair et en sombre) |
| 23 | Question : mannequins 3D plus clairs, libres de droit, ou photos réelles ? | Réponse donnée (rien d'implémenté) : le plus simple et le plus clair à court terme = schéma anatomique 2D en SVG open source `react-native-body-highlighter` (MIT, v3.2.0, dépend de react-native-svg déjà présent ⇒ livrable par mise à jour à distance). 3D temps réel déconseillé (modules natifs, poids, performances) ; modèles anatomiques libres type Z-Anatomy/BodyParts3D en CC BY-SA (attribution + partage à l'identique, à faire valider). Photos/vidéos réelles : tournage maison avec un modèle et autorisation écrite de droit à l'image, ou banque d'exercices sous licence commerciale |
| 24 | Pouvoir mettre sa séance en pause | ✅ Bouton pause/reprise, chrono figé et grisé, bandeau « Séance en pause », repos arrêté ; valider une série relance la séance ; pause visible dans la mini-barre et la carte « Séance en cours ». Serveur (migration `20261202130000_workout_pause`) : `paused_seconds` (borné par la durée), `duration_seconds` recalculée hors pauses (colonne générée modifiée via PostgreSQL 17, privilèges conservés). Tests unitaires + intégration + hébergé |
| 25 | Suivre les courbes de progression dans l'espace perso | ✅ Onglet « Progression » dans son propre profil (bilans, stats, records), visible uniquement par soi. L'utilisateur précise ensuite que ce n'était pas nécessaire (déjà dans Bilans) : conservé pour l'instant, « on verra plus tard » |
| 26 | Remplacer le mannequin maison (« très moche, on ne comprend rien ») par une bibliothèque 2D libre et claire | ✅ `react-native-body-highlighter` 3.2.0 (MIT, uniquement react-native-svg ⇒ mise à jour à distance) : schéma anatomique face/dos détaillé, principal / secondaires / repos aux couleurs du thème (clair et sombre), légende, réglage silhouette homme/femme, mention de licence (Réglages → Licences open source, `THIRD_PARTY_NOTICES.md`) |
| 27 | (coach testeur) Le rameur mis en échauffement propose séries/reps/charge au lieu d'une durée en minutes ; pas de charge obligatoire pour certains exercices | ✅ Programmes et routines : champs selon le type de suivi (durée en minutes pour le cardio, en secondes sinon ; pas de charge au poids du corps ; lest/assistance si utile). Les routines enregistrent une vraie durée (anciennes valeurs en « reps » reprises). En séance, la durée visée est proposée |
| 28 | Impossible de prescrire 1 série de 5 puis 3 séries de 8 (mêmes séries/reps/charge partout) | ✅ « Détailler série par série » : cibles par série (reps, charge, durée), 1 à 20 séries. Migration `20261204100000_program_targets` (`set_targets` validé par le serveur, `target_duration_seconds`, copie vers l'élève). Détail : « 1 × 5 reps · 100 kg, 3 × 8 reps · 85 kg ». En séance, la consigne passe avant la dernière performance (colonne « Préc. » inchangée) |
| 29 | Dans l'espace coach, impossible de modifier ou supprimer un programme (seulement dans Entraînement) | ✅ Cartes de programmes de l'espace coach : ouvrir, « Modifier le programme », « Attribuer », supprimer (confirmation) |
| 30 | Pouvoir envoyer des photos dans le bilan | ✅ Migration `20261204110000_checkin_photos` : bucket privé, table `body_measurement_photos`, accès personne + coach avec partage (jamais l'audience du profil), 4 max (fonction SECURITY DEFINER : une règle de storage.objects ne peut pas interroger storage.objects), existence vérifiée, export RGPD, `delete-account` redéployée. App : « Prendre une photo » / « Galerie », recompression sans métadonnées, galerie dans Bilans, Mon coach et fiche élève, visionneuse plein écran. Vérifié : intégration, navigateur (envoi réel depuis l'app), hébergé (0 fichier restant après suppression des comptes) |

Livraison des corrections : build 3 (nouveau module natif clavier), puis mises à jour à distance (EAS Update, canal `preview`, `npx eas-cli update --channel preview --environment preview --platform android`) ; l'app applique la nouvelle version au démarrage. Le build 2 a été annulé (remplacé par le 3). **Build 3 réussi** (versionCode 3, build EAS `a0c43f86-7009-4957-b0d5-3b5781884b15`) : serveur hébergé confirmé, expo-doctor 20/20, runtime `1.0.0`, canal `preview`, module clavier compilé.

**Build 4 réussi** (01/12/2026, version 1.1.0, versionCode 4, build EAS `426dbda7-f37d-470c-bdfb-67a09fde4089`, commit `238b9a9`) : serveur hébergé confirmé, runtime `1.1.0`, canal `preview`, expo-audio et expo-asset compilés, Gradle OK ; expo-doctor 19/20 (`expo-asset` non déclaré directement, alors qu'il était installé et compilé via `expo`, corrigé ensuite au commit `23acf1a`). APK : lien de téléchargement sur expo.dev (projet `@lmaximepdev/liftr` → Builds, connexion requise ; non recopié ici, le dépôt étant public). Le RPE (retour 13) arrive sur ce build par mise à jour à distance (groupe `db7b26c9-f6fb-4b70-9e93-ee2ef08f5a9a`, bundle vérifié).

> ⚠️ **Règle de publication** : une application n'accepte une mise à jour à distance que si celle-ci est **plus récente que le bundle intégré à son build**. Une mise à jour publiée pendant qu'un build est en file d'attente ou en cours est donc ignorée par ce build : il faut la **republier une fois le build terminé**. Cela s'est produit avec la 1re publication du RPE (groupe `4e6ccb47…`, 15:20 UTC, antérieure au bundle du build 4 créé vers 15:29–15:34), republiée à 15:52.

## 7. Problèmes connus / limites

- Cardio : durée seulement (en minutes), pas encore de distance ni d'allure (course, vélo, rameur) ; « marche du fermier » et portés non inclus faute de suivi charge + distance.
- Bilans : tours en centimètres uniquement (pas de pouces pour les utilisateurs en livres) ; photos de bilan en place (retour 30), consentement explicite à faire valider (docs/JURIDIQUE.md §13).

- Charges affichées avec un point décimal (« 87.5 kg ») même en français : formatage localisé à généraliser (`formatWeight`).
- Pas de simulateur iOS/Android dans l'environnement de développement cloud : les écrans sont vérifiés sur le rendu web et les bundles natifs sont compilés, mais un **test sur de vrais téléphones** (build `development`) reste indispensable avant publication (caméra, vidéo, notifications, retours haptiques).
- Notifications push : non testables de bout en bout sans projet EAS, clé APNs et FCM.
- Vidéos : pas de compression côté appareil sur Android (nécessite un module natif) ; les métadonnées des vidéos (dont une éventuelle position GPS ajoutée par l'appareil photo) ne sont pas encore retirées — à traiter par transcodage serveur lors du passage à Bunny Stream / Cloudflare Stream. Les **photos**, elles, sont recompressées sans métadonnées.
- Non construit (préparé dans les données ou l'architecture) : annotations dessinées sur les vidéos, connexion Apple/Google, liens universels, paiements.
- `docs.expo.dev`, `api.expo.dev` et `ghcr.io` ne sont pas joignables depuis l'environnement de développement cloud : installation avec `EXPO_OFFLINE=1`, images Supabase tirées depuis Docker Hub (`SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io`).

---

## 8. Éléments nécessitant une validation professionnelle

Liste détaillée : [`docs/JURIDIQUE.md`](docs/JURIDIQUE.md). En résumé :
- CGU et politique de confidentialité : **modèles à faire valider par un juriste** (RGPD, sous-traitants, transferts hors UE, durées de conservation).
- Mesures corporelles et séances : possibles **données de santé** (art. 9 RGPD) → consentement explicite à confirmer.
- Âge minimum (16 ans par défaut, configurable) à confirmer selon les pays ciblés ; DSA ; statut des coachs (carte professionnelle en France pour l'encadrement rémunéré) ; marque « LIFTR ».
- Toute communication santé : LIFTR ne fournit aucun avis médical.
