# LIFTR

Application mobile (iOS + Android, une seule base de code) qui réunit **le suivi de musculation**, **un réseau social sportif** et **le coaching professionnel** (programmes, vidéos privées commentées à la seconde près).

> Document de référence du projet (architecture, décisions, avancement) : [`PROJECT.md`](PROJECT.md).
> Guides : [Déploiement Supabase](docs/DEPLOIEMENT-SUPABASE.md) · [Publication sur les stores](docs/STORES.md) · [Sécurité](docs/SECURITE.md) · [Points juridiques à valider](docs/JURIDIQUE.md).

---

## Fonctionnalités

| Domaine | Contenu |
|---|---|
| Entraînement | Séance en cours hors-ligne (survit à la fermeture de l'app), saisie rapide des séries, ressenti **RPE 0–10** par série (visible par le coach), chronomètre de repos, performances précédentes, records détectés en direct puis confirmés par le serveur, 1RM **estimé** (Epley, 1–12 reps), historique filtrable, fiche exercice avec schéma musculaire et graphiques, statistiques, routines, programmes hebdomadaires, échauffement séparé, programmes avec séries détaillées et durées, bilans (mensurations et photos privées) avec courbes, 201 exercices FR/EN dans 9 disciplines (musculation, cardio, poids du corps, cross-training, haltérophilie, kettlebell, pliométrie, gainage, mobilité) + exercices personnalisés, kg/lb |
| Social | Fil des abonnements (pagination par curseur), publications (séance, record, photo, vidéo, texte) avec audience public/abonnés/privé, likes, commentaires et réponses, enregistrements, Explorer (récent, populaire, recherche de personnes et de publications), profils publics, comptes privés et demandes d'abonnement, comparaison consentie, centre d'activité |
| Coaching | Profil coach (spécialités, certifications), demandes/invitations consenties des deux côtés, partage choisi par l'élève (séances, records, mesures), programmes attribués (copie personnalisée), vidéos privées avec retours horodatés, fin de relation = fin d'accès immédiate |
| Communauté | Challenges officiels (générés par le serveur) et entre amis, progression calculée côté serveur, classements respectant la confidentialité, 21 badges |
| Messagerie | Messages privés texte et **vocaux** en temps réel entre utilisateurs (règles côté serveur : blocage, coach/élève, « qui peut m'écrire »), non-lus, suppression de ses messages |
| Notifications | Centre d'activité en temps réel, push par catégorie (Expo Push via Edge Function), rappels d'entraînement locaux |
| Confidentialité (RGPD) | Consentements horodatés et versionnés, export de toutes ses données (JSON), suppression réelle du compte **et des fichiers**, blocage, signalement, modération |

Aucune fonctionnalité n'est réservée à un abonnement : la monétisation est seulement préparée (table `subscriptions`, hook `useEntitlements`).

## Stack

Expo SDK 58 · React Native 0.88 · TypeScript (strict) · Expo Router · TanStack Query · Zustand · i18next (FR/EN) · Supabase (Postgres 17 + RLS, Auth, Storage, Realtime, Edge Functions) · Jest + Testing Library.

---

## Démarrage local

### Prérequis

- Node.js 20+ et npm
- Docker (pour la base Supabase locale)
- Application **Expo Go** sur un téléphone, ou un simulateur iOS / émulateur Android

### 1. Installer

```bash
npm install
```

### 2. Lancer Supabase en local

```bash
npx supabase start          # base, auth, stockage, temps réel (Docker)
npx supabase status         # affiche l'URL de l'API et la clé « Publishable »
```

Les 20 migrations (schéma, RLS, fonctions, bibliothèque d’exercices, badges, privilèges explicites de l’API, messagerie, coaching, échauffement, pause, cibles de programme, photos de bilan) sont appliquées automatiquement.

### 3. Configurer l'application

```bash
cp .env.example .env
```

Renseigner dans `.env` :

- `EXPO_PUBLIC_SUPABASE_URL` : `http://127.0.0.1:54321` (sur un téléphone physique : l'IP locale de l'ordinateur, par ex. `http://192.168.1.20:54321`) ;
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` : la clé **Publishable** (`sb_publishable_…`) affichée par `npx supabase status`.

> ⚠️ Seule la clé **publishable** va dans l'application. La clé secrète (`sb_secret_…` / `service_role`) ne doit **jamais** apparaître dans `.env`, dans le code ou dans Git : elle n'est utilisée que par les Edge Functions, côté serveur.

### 4. Lancer l'application

```bash
npx expo start              # QR code pour Expo Go, « i » iOS, « a » Android, « w » web
```

### 5. Données de démonstration (développement uniquement)

```bash
npm run db:seed-dev
```

Crée 5 comptes fictifs avec séances, publications, relation coach/élève et programme. Connexion : `demo@liftr.local` / `Demo-liftr-2026!`.
Le script **refuse de s'exécuter** sur une URL qui n'est pas locale : ces données n'existent jamais en production.

---

## Tests

```bash
npm test                    # tests unitaires et de composants (aucun réseau)
npm run test:integration    # scénarios réels contre la stack Supabase locale
npm run typecheck           # TypeScript
npm run export:check        # compile les bundles iOS et Android
```

| Suite | Contenu |
|---|---|
| Unitaires (105) | Calculs (conversions kg/lb, 1RM, volumes, records en direct), séance en cours, construction de l'envoi, file de synchronisation hors-ligne (réessais, refus conservés, rejeu idempotent), client d'upload reprenable TUS, traduction des erreurs, composants (bouton, saisie numérique, état vide) |
| Intégration (105) | Inscription, connexion, profils, pseudo unique ; séance, séries, records recalculés ; publication, like, commentaire, abonnement, compte privé, blocage, limitation de débit ; coaching : accès vidéo **autorisé** pour le coach actif, **refusé** à un inconnu, à un autre coach, par URL publique et après la fin de la relation ; upload reprenable réel de 7 Mo avec reprise ; export et suppression RGPD ; challenges et badges |

---

## Scripts utiles

| Commande | Rôle |
|---|---|
| `npm run db:start` / `db:stop` | Démarrer / arrêter Supabase local |
| `npm run db:reset` | Réinitialiser la base locale (rejoue les migrations) |
| `npm run db:types` | Régénérer `src/types/database.ts` depuis le schéma |
| `npm run db:reference-data` | Régénérer la migration des exercices et badges depuis `supabase/data/` |
| `npm run db:seed-dev` | Données de démonstration locales |
| `node scripts/generate-icons.cjs` | Régénérer icônes et écran de démarrage depuis le logo vectoriel |
| `LIFTR_SMOKE_URL=… LIFTR_SMOKE_KEY=… node scripts/smoke-remote.mjs` | Vérifier de bout en bout un projet Supabase **déployé** (comptes temporaires supprimés à la fin) |

## Structure

```
src/app/          Écrans (Expo Router) — aucune logique métier
src/components/   Design system (ui, brand, charts)
src/features/     Modules métier : auth, profile, training, social, coaching, challenges, notifications, settings
src/services/     Intégrations remplaçables : supabase, media (abstraction fournisseur vidéo), sync (hors-ligne), notifications
src/lib/          Utilitaires purs (erreurs, dates, i18n, stockage)
supabase/         Migrations SQL, Edge Functions, données de référence
tests/            unit/ et integration/
docs/             Guides de déploiement, stores, sécurité, juridique
```

## Mise en production

1. **Supabase** : créer le projet, appliquer les migrations, déployer les fonctions, configurer les secrets → [docs/DEPLOIEMENT-SUPABASE.md](docs/DEPLOIEMENT-SUPABASE.md).
2. **Builds et stores** (EAS, Apple, Google, notifications push) → [docs/STORES.md](docs/STORES.md).
3. **Juridique** : faire valider CGU, politique de confidentialité et âge minimum → [docs/JURIDIQUE.md](docs/JURIDIQUE.md).

## Licence

Code propriétaire, tous droits réservés : voir [LICENSE](LICENSE). Composants tiers : [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
