/**
 * MODÈLES de documents légaux. ⚠️ À faire relire et valider par un professionnel
 * du droit avant toute publication (RGPD, droit de la consommation, hébergement,
 * transferts hors UE, âge minimum par pays). Les éléments entre crochets sont à
 * compléter. Format : lignes commençant par « # » = titres.
 */
import { LEGAL } from '@/constants/legal';

const frTerms = `# Conditions générales d'utilisation de LIFTR
Version du ${LEGAL.termsVersion}. Éditeur : [Raison sociale], [forme juridique], [adresse], [RCS], contact : ${LEGAL.contactEmail}.
# 1. Objet
LIFTR est une application de suivi d'entraînement de musculation, de réseau social sportif et de mise en relation entre sportifs et coachs.
# 2. Compte
L'inscription est réservée aux personnes âgées d'au moins ${LEGAL.minimumAge} ans. Tu es responsable de la confidentialité de tes identifiants et des informations publiées depuis ton compte.
# 3. Santé et sécurité
LIFTR ne fournit aucun avis médical. Les estimations (dont le 1RM estimé), comparaisons, classements et challenges sont indicatifs. Consulte un professionnel de santé avant de commencer un programme et arrête-toi en cas de douleur.
# 4. Contenus publiés
Tu restes propriétaire des contenus que tu publies. Tu accordes à LIFTR une licence non exclusive, gratuite et mondiale pour les héberger et les afficher aux personnes que tu as choisies, pour la seule durée de leur publication. Sont interdits : contenus illicites, haineux, harcelants, sexuels, dangereux, trompeurs ou portant atteinte aux droits de tiers.
# 5. Coaching
Les coachs sont des utilisateurs indépendants. Seules les certifications marquées « Vérifiée par LIFTR » ont été contrôlées. La relation coach/élève nécessite l'accord des deux parties et peut être arrêtée à tout moment par chacun.
# 6. Modération
Tout contenu peut être signalé. LIFTR peut masquer ou retirer un contenu et suspendre un compte en cas de manquement aux présentes conditions.
# 7. Disponibilité et responsabilité
Le service est fourni en l'état. [Clauses de limitation de responsabilité à valider juridiquement.]
# 8. Résiliation
Tu peux supprimer ton compte à tout moment depuis Réglages > Mes données. La suppression est définitive.
# 9. Droit applicable
[Droit applicable et juridiction compétente à compléter.]`;

const frPrivacy = `# Politique de confidentialité de LIFTR
Version du ${LEGAL.privacyVersion}. Responsable du traitement : [Raison sociale], [adresse]. Contact : ${LEGAL.contactEmail}. [DPO éventuel.]
# Données collectées
Compte : e-mail, mot de passe (chiffré par notre fournisseur d'authentification). Profil : pseudo, nom affiché, photo, bio, réglages. Entraînement : séances, séries, charges, records, poids de corps si tu le renseignes. Social : publications, commentaires, likes, abonnements, signalements. Coaching : relations, programmes, vidéos envoyées et commentaires. Appareil : jeton de notifications push. Aucune donnée de localisation n'est collectée.
# Finalités et bases légales
Fournir le service (exécution du contrat), sécuriser la plateforme et modérer (intérêt légitime), envoyer des notifications (consentement, désactivable par catégorie).
# Destinataires
Les personnes que tu choisis selon tes réglages de visibilité ; ton coach, uniquement pour les données que tu l'autorises à voir ; nos sous-traitants techniques : Supabase (hébergement, base de données, stockage — [région d'hébergement à préciser]) et Expo (acheminement des notifications push). [Transferts hors UE et garanties à préciser.]
# Durée de conservation
Tant que ton compte est actif. À la suppression du compte, tes données et fichiers sont effacés de manière définitive [délai de purge des sauvegardes à préciser].
# Tes droits
Accès, rectification, effacement, portabilité (export JSON depuis Réglages > Mes données), opposition et limitation. Tu peux aussi saisir l'autorité de contrôle (en France : la CNIL).
# Mineurs
LIFTR est réservé aux personnes d'au moins ${LEGAL.minimumAge} ans.
# Sécurité
Contrôle d'accès strict côté serveur pour chaque donnée, vidéos de coaching privées accessibles uniquement par liens temporaires, sessions stockées dans le trousseau sécurisé de l'appareil.`;

const enTerms = `# LIFTR Terms of Use
Version ${LEGAL.termsVersion}. Publisher: [Company name], [legal form], [address], [registration], contact: ${LEGAL.contactEmail}.
# 1. Purpose
LIFTR is an app for strength-training tracking, a fitness social network, and a way to connect athletes and coaches.
# 2. Account
You must be at least ${LEGAL.minimumAge} years old. You are responsible for keeping your credentials confidential and for content posted from your account.
# 3. Health and safety
LIFTR does not provide medical advice. Estimates (including the estimated 1RM), comparisons, leaderboards and challenges are indicative only. Consult a health professional before starting a program and stop if you feel pain.
# 4. Your content
You keep ownership of your content. You grant LIFTR a non-exclusive, royalty-free, worldwide license to host and display it to the audience you choose, only while it is published. Illegal, hateful, harassing, sexual, dangerous, misleading or infringing content is forbidden.
# 5. Coaching
Coaches are independent users. Only certifications marked “Verified by LIFTR” have been checked. A coaching relationship requires both parties’ consent and can be ended by either party at any time.
# 6. Moderation
Any content can be reported. LIFTR may hide or remove content and suspend accounts that breach these terms.
# 7. Availability and liability
The service is provided as is. [Liability clauses to be validated by counsel.]
# 8. Termination
You can delete your account at any time from Settings > My data. Deletion is permanent.
# 9. Governing law
[Governing law and jurisdiction to be completed.]`;

const enPrivacy = `# LIFTR Privacy Policy
Version ${LEGAL.privacyVersion}. Controller: [Company name], [address]. Contact: ${LEGAL.contactEmail}. [DPO if any.]
# Data we collect
Account: email, password (hashed by our authentication provider). Profile: username, display name, photo, bio, settings. Training: workouts, sets, weights, records, bodyweight if you enter it. Social: posts, comments, likes, follows, reports. Coaching: relationships, programs, videos you send and comments. Device: push notification token. No location data is collected.
# Purposes and legal bases
Providing the service (contract), securing the platform and moderation (legitimate interest), notifications (consent, can be disabled per category).
# Recipients
The people you choose through your visibility settings; your coach, only for the data you allow; our processors: Supabase (hosting, database, storage — [hosting region to specify]) and Expo (push notification delivery). [International transfers and safeguards to specify.]
# Retention
As long as your account is active. When you delete your account, your data and files are permanently erased [backup purge delay to specify].
# Your rights
Access, rectification, erasure, portability (JSON export from Settings > My data), objection and restriction. You may also contact your data protection authority.
# Minors
LIFTR is only for people aged ${LEGAL.minimumAge} and over.
# Security
Strict server-side access control on every piece of data, private coaching videos only reachable through temporary links, sessions stored in the device’s secure keychain.`;

export const LEGAL_DOCUMENTS = {
  fr: { terms: frTerms, privacy: frPrivacy },
  en: { terms: enTerms, privacy: enPrivacy },
} as const;

export type LegalDocument = 'terms' | 'privacy';
