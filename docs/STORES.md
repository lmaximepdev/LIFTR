# Builds et publication sur l'App Store et Google Play

LIFTR se compile dans le cloud avec **EAS** (Expo Application Services) : aucun Mac ni Android Studio n'est nécessaire. Toutes les commandes se lancent depuis le dossier du projet.

> Prérequis : le back-end de production est en ligne ([DEPLOIEMENT-SUPABASE.md](DEPLOIEMENT-SUPABASE.md)) et les textes juridiques sont validés ([JURIDIQUE.md](JURIDIQUE.md)).

---

## 1. Comptes nécessaires

| Compte | Coût | Délai | Pour |
|---|---|---|---|
| [expo.dev](https://expo.dev) | Gratuit (offre payante pour plus de builds) | Immédiat | Builds cloud, envoi aux stores, notifications push |
| [Apple Developer Program](https://developer.apple.com/programs/) | 99 $ / an (ou équivalent local) | 1 à 2 jours ; plus long en tant qu'**organisation** (numéro D-U-N-S requis) | App Store, TestFlight, notifications iOS |
| [Google Play Console](https://play.google.com/console) | 25 $ une seule fois | Vérification d'identité de quelques jours | Google Play |
| [Firebase](https://console.firebase.google.com) | Gratuit | Immédiat | Notifications push Android (FCM) |

> ⚠️ **Nouveau compte Google Play personnel** : avant de pouvoir publier en production, Google exige un **test fermé avec au moins 12 testeurs pendant 14 jours consécutifs**. Prévoir ce délai et recruter les testeurs tôt (un compte « organisation » n'est pas concerné).

## 2. Relier le projet à EAS

```bash
npx eas-cli@latest login
npx eas-cli@latest init
```

`init` crée le projet sur expo.dev et ajoute `extra.eas.projectId` et `owner` dans `app.json` : **indispensable pour les notifications push**. Valider cette modification dans Git.

## 3. Variables de l'application (publiques)

L'application a besoin de l'URL et de la clé **publishable** Supabase (voir [DEPLOIEMENT-SUPABASE.md §2](DEPLOIEMENT-SUPABASE.md#2-où-trouver-lurl-et-les-clés)). Elles sont stockées sur EAS, pas dans Git :

```bash
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --visibility plaintext
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value sb_publishable_xxx --visibility plaintext
```

Répéter pour les environnements `preview` et `development` (avec un projet Supabase de test si possible).

> Ces valeurs sont **publiques par nature** (elles finissent dans l'application). La clé secrète Supabase ne doit **jamais** être ajoutée à EAS. L'application refuse d'ailleurs de démarrer si on lui donne une clé secrète par erreur.

## 4. Profils de build (`eas.json`)

| Profil | Usage | Commande |
|---|---|---|
| `development` | Application de développement sur téléphone (remplace Expo Go ; **nécessaire pour tester les notifications push**) | `npx eas-cli@latest build --profile development --platform android` (ou `ios`) |
| `preview` | Version de test à partager (APK Android installable directement ; iOS ad hoc pour les appareils enregistrés avec `eas device:create`) | `npx eas-cli@latest build --profile preview --platform android` |
| `production` | Version des stores (AAB Android, IPA iOS) ; numéro de build incrémenté automatiquement | `npx eas-cli@latest build --profile production --platform all` |

Lors du premier build iOS, EAS demande la connexion au compte Apple et crée automatiquement l'identifiant `app.liftr.mobile`, les certificats et les profils de provisionnement. Répondre **oui** à la question sur les notifications push : EAS crée la clé APNs.

## 5. Notifications push

**iOS** : rien de plus que la clé APNs créée par EAS (étape 4).

**Android (FCM v1)** :

1. Firebase → **Créer un projet** → **Ajouter une application Android** avec le nom de package `app.liftr.mobile`.
2. Télécharger `google-services.json`, le placer à la racine du projet et ajouter dans `app.json` : `"android": { "googleServicesFile": "./google-services.json" }`.
3. Firebase → **Paramètres du projet → Comptes de service → Générer une nouvelle clé privée** (fichier JSON).
4. Envoyer cette clé à EAS : `npx eas-cli@latest credentials` → Android → production → *Google Service Account* → *FCM V1*.
   Ce fichier JSON est **secret** : ne jamais le valider dans Git (déjà exclu par `.gitignore`), le supprimer de l'ordinateur après l'envoi.

**Serveur** : configurer les secrets de la fonction `push-dispatch` ([DEPLOIEMENT-SUPABASE.md §6](DEPLOIEMENT-SUPABASE.md#6-notifications-push-côté-serveur)).

Test : installer un build `development` sur un vrai téléphone, se connecter, accepter les notifications, puis faire liker une publication par un autre compte.

## 6. App Store (iOS)

1. **App Store Connect → Apps → +** : nom « LIFTR » (s'il est disponible), langue principale, identifiant de bundle `app.liftr.mobile`, SKU libre.
2. Envoyer le build : `npx eas-cli@latest submit --platform ios --latest` (puis le distribuer aux testeurs via **TestFlight**).
3. Renseigner la fiche :
   - **URL de la politique de confidentialité** et **URL d'assistance** : pages web publiques (obligatoires) ;
   - **Confidentialité de l'app** (« étiquettes ») : adresse e-mail, identifiant utilisateur, contenus (photos, vidéos, publications, commentaires), données de forme physique (séances, records, mesures facultatives), données d'utilisation des notifications. Aucune donnée n'est utilisée pour le pistage publicitaire ;
   - **Classification par âge** : questionnaire (contenus générés par les utilisateurs, interactions sociales) ;
   - **Captures d'écran** iPhone 6,9 pouces (1290 × 2796 ou 1320 × 2868).
4. **Informations pour la vérification** : fournir à Apple un **compte de test** créé sur le serveur de **production** (avec quelques séances), car l'application exige une connexion. Ne jamais réutiliser les comptes de démonstration locaux.
5. Points vérifiés par Apple et déjà couverts : suppression du compte dans l'app (Réglages → Mes données), signalement, blocage et modération des contenus (obligatoires pour les réseaux sociaux), chiffrement déclaré (`ITSAppUsesNonExemptEncryption: false`). La connexion « Se connecter avec Apple » n'est obligatoire que si une connexion Google/Facebook est proposée : ce n'est pas le cas.
6. LIFTR est configuré **iPhone uniquement** (`supportsTablet: false`) : il reste installable sur iPad en mode iPhone, sans exiger de captures iPad.

## 7. Google Play (Android)

1. **Play Console → Créer une application** : nom, langue, application gratuite.
2. Premier envoi **manuel** (exigence de Google) : `npx eas-cli@latest build --profile production --platform android`, télécharger le fichier `.aab` depuis expo.dev et l'importer dans **Tests → Tests internes**.
3. Envois suivants automatisés : créer un compte de service Google Cloud avec accès à la Play Console, télécharger sa clé JSON (secrète), puis `npx eas-cli@latest submit --platform android --latest`.
4. Renseigner la fiche et les déclarations :
   - **Sécurité des données** : mêmes données que pour Apple ; chiffrement en transit : oui ; suppression des données : oui ;
   - **Suppression du compte** : Google exige en plus de l'option dans l'app une **URL web** où demander la suppression sans réinstaller l'app (page simple avec adresse e-mail de contact ou formulaire) ;
   - **Classification du contenu** (questionnaire IARC), **public cible** (pas destiné aux enfants), **politique de confidentialité** (URL) ;
   - **Visuels** : icône 512 × 512 (`node scripts/generate-icons.cjs` produit l'icône 1024 à réduire), bannière 1024 × 500, au moins 2 captures d'écran téléphone.
5. Permissions Android déclarées : Internet, vibration (retours haptiques), appareil photo et micro (filmer ses exercices), lecture du stockage (anciennes versions d'Android). La **localisation est explicitement bloquée**.

## 8. Avant chaque version

```bash
npm run typecheck && npm run lint && npm test
npm run test:integration    # stack locale démarrée
npm run export:check        # compile les bundles iOS et Android
```

Puis augmenter `version` dans `app.json` (ex. `1.0.1`) ; le numéro de build est géré par EAS.

## 9. Évolutions possibles

- **Mises à jour à distance** (corrections JavaScript sans repasser par les stores) : installer `expo-updates` puis `npx eas-cli@latest update:configure`.
- **Liens universels** (`https://liftr.app/...` ouvrant l'app) : nécessite un nom de domaine et la publication des fichiers d'association Apple/Android.
- **Connexion Apple / Google** : à ajouter avec les identifiants correspondants (et « Se connecter avec Apple » devient alors obligatoire sur iOS).
