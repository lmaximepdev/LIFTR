# Modèle de sécurité de LIFTR

Principe directeur : **l'application mobile n'est jamais digne de confiance**. Toute règle (qui peut lire, écrire, voir une vidéo, modifier un compteur) est appliquée par le serveur. L'interface ne fait que refléter ces règles.

---

## 1. Clés et secrets

| Élément | Où il vit | Jamais |
|---|---|---|
| URL Supabase + clé **publishable** | Application (`EXPO_PUBLIC_*`) | — (publiques par nature, protégées par la RLS) |
| Clé **secrète** / `service_role` | Edge Functions uniquement (fournie par Supabase) | Dans l'app, dans `.env`, dans EAS, dans Git |
| `PUSH_DISPATCH_SECRET` | Secrets Supabase + Vault (base) | Dans l'app ou dans Git |
| Clés Firebase / Google Play (comptes de service) | EAS (envoyées puis supprimées localement) | Dans Git (exclues par `.gitignore`) |

- L'application **refuse de démarrer** si on lui fournit une clé secrète par erreur (`src/lib/env.ts`).
- Vérifié sur les bundles iOS et Android compilés : aucune clé secrète présente.
- La session utilisateur est chiffrée sur l'appareil (clé AES conservée dans le trousseau iOS / Keystore Android via SecureStore).

## 2. Base de données

- **RLS activée sur toutes les tables.** Chaque lecture et écriture passe par des politiques qui vérifient l'identité (`auth.uid()`), la confidentialité du compte, l'audience de la publication, les blocages et les relations de coaching.
- **Schéma `private`** non exposé par l'API : les fonctions d'aide aux règles de sécurité, les triggers et les calculs ne peuvent pas être appelés depuis l'application.
- **Privilèges par colonne** : un utilisateur ne peut pas modifier ses compteurs (abonnés, likes), son statut de coach vérifié, la vérification d'une certification, ni ses rôles.
- **Fonctions RPC** :
  - `SECURITY INVOKER` pour écrire ses propres données (la RLS s'applique quand même) ;
  - `SECURITY DEFINER` uniquement pour les machines à états (demandes d'abonnement, relations coach/élève, attribution de programme, revue vidéo, modération), avec contrôles explicites et `search_path` vide.
- **Calculs côté serveur** : records, volumes, progression des challenges, badges, classements. Le client ne peut pas « déclarer » un record.
- **Limitation de débit** par triggers : publications, commentaires, abonnements, signalements, envois de vidéos.
- **Blocage** : masque le contenu dans les deux sens, retire les abonnements, met fin au coaching.

### Messagerie privée

- Conversations visibles **uniquement** par leurs deux membres (RLS), y compris en temps réel.
- Qui peut écrire à qui est décidé par le serveur : jamais entre comptes bloqués ; coach et élève toujours ; sinon selon le réglage du destinataire (tout le monde / ses abonnements / personne). On peut toujours répondre à quelqu'un qui nous a écrit.
- Impossible d'usurper l'expéditeur ou de modifier un message ; chacun peut supprimer ses propres messages. Limite : 30 messages par minute.
- Inclus dans l'export RGPD ; supprimés avec le compte.

### Bilans et photos de bilan

- Mensurations visibles par la personne ; par son coach **seulement** si l'élève partage ses bilans (réglage du suivi, révocable).
- Photos : bucket **privé** `checkin-photos`, chemin `{propriétaire}/{bilan}/{photo}`, lecture par URL signée temporaire, réservée à la personne et à son coach avec partage — **jamais** selon l'audience du profil, même si les mesures sont publiques.
- Dépôt contrôlé par le serveur : dossier de la personne, bilan qui lui appartient, fichier réellement présent, 4 photos maximum par bilan ; le coach ne peut ni ajouter ni supprimer.
- Images recompressées par l'application (métadonnées et position GPS retirées) ; listées dans l'export RGPD ; supprimées avec le compte.

## 3. Médias et vidéos privées

- Buckets **privés** pour les publications et les vidéos de coaching ; seul le bucket des avatars est public.
- Chemins toujours préfixés par l'identifiant du propriétaire ; écriture interdite dans le dossier d'un autre utilisateur (vérifié aussi pour l'upload reprenable).
- Lecture uniquement par **URL signées valables 1 heure**, délivrées seulement si la RLS de `storage.objects` autorise l'utilisateur. **Connaître l'URL d'une vidéo privée ne suffit pas** : l'URL publique renvoie une erreur.
- Vidéo de coaching visible par l'élève et par **son coach actif uniquement** ; dès la fin de la relation, plus aucune nouvelle URL n'est délivrée.
- `register_media` vérifie côté serveur l'existence réelle du fichier, son propriétaire, son type et lit lui-même sa taille.
- Les images sont recompressées avant envoi (les métadonnées EXIF, dont la position GPS, sont supprimées).

## 4. Fonctions serveur

- `delete-account` : authentification obligatoire, confirmation explicite requise, suppression de tous les fichiers de l'utilisateur puis du compte (cascade sur toutes ses données).
- `push-dispatch` : appelable uniquement avec le secret partagé (comparaison à temps constant), respecte les préférences de notification, nettoie les jetons invalides.

## 5. Ce que les tests vérifient

Les 105 tests d'intégration s'exécutent contre une vraie instance Supabase (Auth, Postgres, Storage) :

- un inconnu ne voit ni les publications privées, ni les comptes privés, ni les séances non partagées ;
- un utilisateur ne peut modifier ni les données ni les compteurs d'un autre ;
- vidéo de coaching : accès **autorisé** au coach actif, **refusé** à un inconnu, à un autre coach, via l'URL publique et après la fin de la relation ;
- blocage, limitation de débit, consentement à la comparaison ;
- export RGPD complet et suppression réelle du compte et des fichiers ;
- upload reprenable : écriture refusée dans le dossier d'autrui.

## 6. À faire avant et après le lancement

- Lancer **Advisors → Security** dans le tableau de bord Supabase après chaque migration.
- Activer la **protection contre les mots de passe compromis** et, si souhaité, un CAPTCHA à l'inscription (Authentication → Attack Protection).
- Faire réaliser un **audit de sécurité externe** (test d'intrusion) avant une forte croissance.
- Mettre en place une procédure de réponse aux incidents (notification CNIL sous 72 h en cas de fuite de données personnelles).
