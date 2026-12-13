# Déployer le back-end Supabase

Ce guide met en ligne la base de données, les règles de sécurité, le stockage et les fonctions serveur de LIFTR sur un projet Supabase hébergé (offre Free au lancement, Pro ensuite).

---

## 1. Créer le projet

1. Créer un compte sur [supabase.com](https://supabase.com) puis **New project**.
2. Choisir une **région proche des utilisateurs** (pour l'Europe : Frankfurt, Paris ou Ireland — l'hébergement dans l'UE simplifie la conformité RGPD).
3. Choisir un **mot de passe de base de données** fort et le conserver dans un gestionnaire de mots de passe (il n'est pas utilisé par l'application).

## 2. Où trouver l'URL et les clés

Dans le tableau de bord du projet :

| Élément | Où le trouver | Où l'utiliser |
|---|---|---|
| **Project URL** (`https://<ref>.supabase.co`) | Bouton **Connect** en haut de la page, ou **Project Settings → Data API** | `EXPO_PUBLIC_SUPABASE_URL` (application) |
| **Publishable key** (`sb_publishable_…`) | **Project Settings → API Keys** | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (application) |
| **Secret key** (`sb_secret_…`) / `service_role` | **Project Settings → API Keys** | **Nulle part dans l'application.** Les Edge Functions la reçoivent automatiquement. |
| **Project ref** (`<ref>`) | Dans l'URL du projet, ou **Project Settings → General** | Commande `supabase link` |

> ⚠️ La clé secrète donne un accès total à la base en contournant la RLS. Ne jamais la mettre dans `.env`, dans le code, dans EAS ou dans Git. Si elle a fuité : **API Keys → révoquer** puis en créer une nouvelle.

## 3. Appliquer le schéma

Depuis le dossier du projet :

```bash
npx supabase login                         # ouvre le navigateur
npx supabase link --project-ref <ref>      # demande le mot de passe de la base
npx supabase db push                       # applique les migrations dans l'ordre
```

**Sans mot de passe de base** (méthode utilisée pour LIFTR) : chaque migration est envoyée à l'API Management avec un jeton personnel (supabase.com/dashboard/account/tokens, à ne jamais enregistrer dans un fichier du dépôt). La migration et son enregistrement dans `supabase_migrations.schema_migrations` s'exécutent dans une seule transaction : en cas d'erreur, rien n'est appliqué. Appliquer les nouvelles migrations dans l'ordre, une seule fois chacune (`select version from supabase_migrations.schema_migrations order by version` liste celles déjà appliquées).

```bash
node scripts/build-migration-query.cjs supabase/migrations/<version>_<nom>.sql > migration.json
curl -sS -X POST "https://api.supabase.com/v1/projects/<ref>/database/query" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  --data-binary @migration.json
```

Les migrations créent : tables et index, RLS sur toutes les tables, fonctions (schéma `private` non exposé), buckets de stockage privés (`post-media`, `coach-videos`) et public (`avatars`) avec leurs règles, bibliothèque d'exercices et badges (données de référence, nécessaires en production), tâches planifiées `pg_cron` (challenges officiels mensuels).

Vérifier ensuite dans **Database → Extensions** que `pg_cron`, `pg_net`, `pg_trgm` et `unaccent` sont actives (elles le sont via les migrations).

> **Privilèges de l'API** : les nouveaux projets Supabase n'exposent plus automatiquement les tables et fonctions créées (réglage « Data API » à la création). La migration `20261130100900_explicit_api_grants.sql` accorde explicitement aux rôles `anon`, `authenticated` et `service_role` exactement les droits validés par les tests : le schéma fonctionne quel que soit ce réglage. Toute nouvelle table ou fonction doit recevoir ses `GRANT` explicites dans sa migration.

Après le déploiement, lancer le **test de bout en bout** (il crée 3 comptes temporaires avec la clé publishable, vérifie séances, records, social, confidentialité, stockage privé et coaching vidéo, puis supprime ces comptes et leurs fichiers) :

```bash
LIFTR_SMOKE_URL=https://<ref>.supabase.co LIFTR_SMOKE_KEY=sb_publishable_xxx node scripts/smoke-remote.mjs
```

Il nécessite que la confirmation des e-mails soit désactivée pendant son exécution (voir §4).

> Ne **jamais** exécuter `npm run db:seed-dev` sur le projet de production (le script le refuse de toute façon).

## 4. Authentification

**Authentication → URL Configuration**

- Site URL : `liftr://`
- Redirect URLs : `liftr://**`

**Authentication → Sign In / Providers → Email**

- **Confirm email** : *désactivé pendant la phase de test* (sans SMTP personnalisé, Supabase n'envoie des e-mails qu'aux membres de l'équipe du projet). **À réactiver avant le lancement public**, une fois le SMTP configuré : l'e-mail de confirmation ramène alors dans l'app via `liftr://auth/callback`.
- Longueur minimale du mot de passe : **8** (identique à la validation de l'app).

**Authentication → Emails → SMTP Settings**

- Configurer un **SMTP personnalisé** (Resend, Postmark, Brevo, Amazon SES…). Le service d'e-mail intégré de Supabase est limité à quelques envois par heure et réservé aux tests : sans SMTP, les inscriptions et réinitialisations de mot de passe échoueront en production.
- Personnaliser les modèles d'e-mails (confirmation, réinitialisation) aux couleurs de LIFTR.

## 5. Fonctions serveur (Edge Functions)

```bash
npx supabase functions deploy delete-account
npx supabase functions deploy push-dispatch --no-verify-jwt
```

- `delete-account` : suppression réelle du compte **et de tous les fichiers** de l'utilisateur (exige une confirmation explicite).
- `push-dispatch` : envoie les notifications push via l'API Expo. Elle n'est pas appelée par l'application mais par la base (via `pg_net`) et se protège par un secret partagé : d'où `--no-verify-jwt`.

`SUPABASE_URL` et la clé secrète sont fournis automatiquement aux fonctions par Supabase.

## 6. Notifications push (côté serveur)

1. Générer un secret aléatoire long, par exemple : `openssl rand -hex 32`.
2. Le donner à la fonction :

   ```bash
   npx supabase secrets set PUSH_DISPATCH_SECRET=<secret>
   # Optionnel, si « Enhanced push security » est activé sur expo.dev :
   npx supabase secrets set EXPO_ACCESS_TOKEN=<jeton expo>
   ```

3. Le donner à la base, dans **SQL Editor** (stockage chiffré Vault) :

   ```sql
   select vault.create_secret('https://<ref>.supabase.co/functions/v1/push-dispatch', 'push_dispatch_url');
   select vault.create_secret('<le même secret>', 'push_dispatch_secret');
   ```

Tant que ces secrets ne sont pas configurés, aucune notification push n'est envoyée (les notifications dans l'app fonctionnent normalement). La partie appareil (identifiants Apple/Google) est décrite dans [STORES.md](STORES.md).

## 7. Stockage vidéo

- Limites par défaut : vidéo coach **50 Mo / 90 s**, vidéo de publication 50 Mo, image 15 Mo (plafond de 50 Mo par fichier sur l'offre Free).
- En passant à l'offre **Pro**, augmenter la limite globale (**Storage → Settings**) puis les limites des buckets et les valeurs de `src/constants/media.ts`.
- Les envois de plus de 6 Mo utilisent l'upload **reprenable** (TUS) : une coupure réseau ne fait pas recommencer depuis le début.
- Migration future vers Bunny Stream ou Cloudflare Stream : ajouter une implémentation de `MediaStorageProvider` (`src/services/media/`) sans toucher aux écrans.

## 8. Après le déploiement

- Régénérer les types si le schéma évolue : `npx supabase gen types typescript --linked > src/types/database.ts`.
- Lancer **Advisors → Security / Performance** dans le tableau de bord et traiter les alertes éventuelles.
- Activer les **sauvegardes** adaptées (quotidiennes sur Pro ; Point-in-Time Recovery en option).
- Désigner au moins un compte **modérateur** pour traiter les signalements (les rôles ne sont attribuables que côté serveur), dans le SQL Editor :

  ```sql
  insert into public.user_roles (user_id, role)
  select id, 'moderator' from public.profiles where username = '<pseudo>';
  ```
