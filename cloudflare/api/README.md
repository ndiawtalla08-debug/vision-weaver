# API TOUT∞SUITE — Cloudflare Workers + D1

Rien n'est déployé automatiquement. La base **existe déjà** : `toutsuite-annonces-db`
(ID `5ec829c9-4e94-4ec7-92e1-41e1173bc239`), liée au Worker par le binding `DB`
dans `wrangler.toml`. **Ne créez pas de nouvelle base.**

## Tables (migrations/0001_init.sql)
users, sessions, user_profiles, stores, store_members, categories, products,
product_images, product_variants, announcements, announcement_images, favorites.

## Commandes — VS Code sous Windows (terminal PowerShell)
```powershell
cd cloudflare\api
npm install
npx wrangler login
npx wrangler d1 list                                   # la base doit apparaître
npx wrangler d1 migrations list toutsuite-annonces-db --remote
npm run migrate:remote                                 # applique 0001_init.sql
npx wrangler d1 execute toutsuite-annonces-db --remote --command "SELECT name FROM sqlite_master WHERE type='table'"
npm run deploy                                         # note l'adresse *.workers.dev
```
Test réel : ouvrez `https://toutsuite-api.<compte>.workers.dev/health`.
Résultat attendu : `{"ok":true,"database":"connected","tables":[...7 tables],"migrated":true}`.
Tant que ce test n'a pas réussi, la base n'est **pas** considérée comme connectée.

Test local (optionnel) : `npm run migrate:local` puis `npm run dev` → http://localhost:8787/health

## Premier administrateur (après `POST /auth/register`)
La migration `0007_admin_user_roles.sql` sépare les rôles des comptes dans `user_roles`, reprend les rôles existants et attribue le rôle administrateur à `admin@toutsuiteannonces.com` si ce compte existe déjà. Elle ne crée aucun compte et ne change aucun mot de passe.

Sécurité : mots de passe PBKDF2-SHA256 salés ; sessions par jeton aléatoire dont seule l'empreinte est stockée.

### Mot de passe temporaire de l’administrateur (migration 0009)

La migration 0009 ajoute `must_change_password` avec la valeur `0` pour les comptes existants. Elle ne crée aucun compte et ne change aucun mot de passe. Après avoir appliqué les migrations et déployé le Worker, l’initialisation manuelle se fait depuis `cloudflare/api` :

Pour utiliser le mot de passe temporaire choisi par l’administrateur sans l’inscrire dans le code ni dans l’historique des commandes, saisissez-le quand PowerShell le demande :

```powershell
$env:ADMIN_TEMPORARY_PASSWORD = Read-Host "Mot de passe temporaire choisi"
npm run admin:temporary-password
Remove-Item Env:ADMIN_TEMPORARY_PASSWORD
```

Cette commande cible uniquement le compte existant `admin@toutsuiteannonces.com`, révoque ses anciennes sessions et enregistre seulement le hachage et le sel du mot de passe choisi, sans le réafficher. Elle ne crée pas le compte s’il est absent. Le changement est obligatoire dès la première connexion et l’espace administrateur reste bloqué jusqu’au remplacement. `POST /auth/change-password` vérifie l’ancien mot de passe, conserve la session courante et révoque les autres sessions.

Sans la variable `ADMIN_TEMPORARY_PASSWORD`, la commande conserve son comportement de secours : elle génère un mot de passe aléatoire et l’affiche une seule fois dans le terminal.

## Inscription et connexion
Le site appelle `POST /auth/register`, puis utilise le jeton retourné. Pour rester compatible
avec le Worker déjà déployé qui ne retourne pas de jeton à l'inscription, le site appelle
automatiquement `POST /auth/login` après création du compte. Le jeton reste dans un cookie
HttpOnly du site ; `GET /me` vérifie la session et récupère `user_profiles`.

La version source de `/auth/register` crée désormais utilisateur, profil et session dans
un même lot D1 et retourne `{ token, expires_at, user }`. Elle n'a pas été déployée automatiquement.
Pour mettre à jour uniquement le Worker existant depuis PowerShell :
```powershell
cd cloudflare\api
npm install
npx wrangler login
npm run deploy
```
Aucune nouvelle base ni migration n'est nécessaire pour cette correction.

## Gestion des produits vendeurs
Le site conserve les fiches IA existantes ; les nouveaux produits du formulaire « Mes produits » sont écrits uniquement dans D1.
Déployer le Worker existant avec `npm run deploy` pour activer ces nouveaux endpoints (aucune migration nécessaire) :
- `GET /me/stores` : boutiques dont la session est propriétaire ou gérant.
- `GET /me/products?store=ID` : tous les produits, brouillons inclus, après contrôle de la boutique.
- `POST /products` : `store_id`, `category_id`, `name`, `description`, `price`, `old_price`, `stock`, `status` (`draft` ou `published`), `image`.
- `PATCH /products/ID` : les mêmes champs ; `store_id` ne peut pas changer.
- `DELETE /products/ID` : contrôle de la boutique réelle du produit avant suppression.
- `GET /products?store=ID` : uniquement les produits publiés d’une boutique active, accessible au public.

Les identifiants sont vérifiés avant toute écriture. Le propriétaire ou gérant est lu depuis `stores`/`store_members`, jamais depuis un identifiant utilisateur fourni par le navigateur. Les photos HTTPS ou JPG/PNG/WebP intégrées sont conservées dans `product_images` dans le même lot que l’écriture du produit ; le formulaire limite les fichiers à 500 Ko. Les boutiques en attente ne deviennent pas publiques lors de la publication d’un produit.

### Vérification après déploiement
Se connecter avec deux comptes ayant chacun leur propre boutique ; relever les IDs retournés par `/me/stores`.
Créer un brouillon avec une photo, confirmer sa présence dans `/me/products?store=ID` et son absence dans `/products?store=ID`.
Modifier le produit, le publier, contrôler tous les champs et la photo via la lecture publique ; tenter sa modification et sa suppression avec la session de l’autre vendeur (403 attendu), puis supprimer le produit avec la session propriétaire et confirmer son absence.
Ne jamais utiliser ni modifier les produits existants pour ces essais : créer un produit temporaire explicitement identifié comme test.

### Résultats vérifiés le 8 novembre 2026
Sur `https://toutsuite-api.ndiawtalla08.workers.dev` : connexion et profil, création d’un produit temporaire dans une boutique de test, brouillon absent du catalogue public, refus 403 de création et suppression entre deux vendeurs, suppression propriétaire puis 404 sur le produit supprimé. Les produits de test ont été supprimés ; les comptes de test et deux boutiques en attente restent enregistrés et ne sont pas publics.
La page boutique lit réellement `/products?store=ID` et affiche les données ; le compte connecté accède à « Mes produits » avec un avertissement honnête de mise à jour requise.
`GET /me/stores`, `GET /me/products` et `PATCH /products/ID` ne sont pas disponibles sur la version déployée (404). Le parcours complet du nouveau formulaire, les photos et la publication ne sont donc pas encore vérifiés en production. Aucun accès de déploiement Cloudflare n’est disponible dans cet environnement.

**Attention à la différence de version :** l’API déployée exige aussi `category` et `contact_email` lors de `POST /stores`, contrairement à la source locale. Comparer et fusionner la source réellement déployée avant de lancer `npm run deploy` ; ne pas remplacer aveuglément les fonctions boutiques existantes. Ne pas recréer la base ni réappliquer la migration initiale.

## Contacts publics des annonces
La migration additive `0002_announcement_contacts.sql` ajoute `contact_phone` et `contact_email` aux annonces. Aucun profil privé n’est copié : les anciennes annonces restent sans contact tant que leur propriétaire ne l’a pas renseigné explicitement.
Fusionner ces changements dans le Worker réellement déployé (notamment conserver sa gestion R2 et son tableau `images`), appliquer `npm run migrate:remote`, puis `npm run deploy`. Ne pas remplacer aveuglément la version en ligne par cette source partielle.
- `POST /announcements` accepte désormais les deux coordonnées publiques optionnelles.
- `PATCH /announcements/ID/contact` accepte uniquement `contact_phone` et/ou `contact_email` ; session obligatoire, identifiant validé, propriétaire vérifié dans D1 ; `null` retire une coordonnée, un champ omis reste inchangé.
- `GET /announcements` inclut les contacts publics seulement pour les annonces publiées, sans joindre `users` ni `user_profiles`.
Le site active automatiquement le bouton téléphone ou email lorsqu’un contact public valide est reçu. Vérifier après déploiement avec une annonce de test et deux comptes : propriétaire autorisé, autre vendeur refusé (403), anonyme refusé (401), coordonnées présentes à la lecture publique seulement après publication.
Cette mise à jour n’a pas été déployée depuis cet environnement, qui n’a pas d’accès Cloudflare.

## Formulaire et messages vendeurs
Appliquer aussi `0003_announcement_messages.sql` sur la base D1 existante, puis fusionner et déployer les handlers : `POST /announcements/ID/messages` (public, annonce publiée obligatoire) et `GET /me/announcement-messages` (session obligatoire, propriétaire uniquement).
Les messages sont conservés dans `announcement_messages`, accessibles au vendeur via **Mon compte → Messages reçus**. Le destinataire vient exclusivement de l’annonce en D1. Validation partagée, champ piège et insertion conditionnelle atomique : au maximum 5 messages par email et 20 par IP par heure (si l’IP n’est pas disponible, plafond commun de sécurité).
La réponse 201 n’est retournée qu’après insertion. Avant déploiement, le formulaire indique explicitement que l’envoi a échoué ; aucune réussite fictive. Aucun email automatique n’est envoyé (aucun domaine expéditeur vérifié). Vérifier après déploiement : envoyer un message de test, le relire dans le compte propriétaire, refuser la lecture à un autre compte, puis supprimer seulement le message de test par son ID.

## « Mes annonces » (migration 0006)

Ordre obligatoire : appliquer la migration **avant** de déployer le Worker, car la liste publique des annonces lit les nouvelles colonnes.

```bash
cd cloudflare/api
npx wrangler d1 migrations list toutsuite-annonces-db --remote   # lecture seule : migrations en attente
npm run migrate:remote                                            # ajoute uniquement des colonnes/tables
npm run deploy
```

Les migrations 0002 à 0006 ne contiennent que des `ALTER TABLE ... ADD COLUMN` et des `CREATE TABLE/INDEX` : aucune donnée n'est supprimée ni modifiée.

## Administration sécurisée (migrations 0007 et 0008)

Depuis `cloudflare/api`, appliquer d'abord `npm run migrate:remote`, vérifier les migrations avec `npx wrangler d1 migrations list toutsuite-annonces-db --remote`, puis lancer `npm run deploy`. La migration 0007 ajoute `user_roles`, copie les rôles existants et ajoute éventuellement le rôle admin du compte initial validé. La migration 0008 ajoute seulement le journal `admin_activity_events` et ses index ; aucune donnée existante n'est supprimée ou modifiée. Le déploiement avant la migration 0007 rendrait les sessions incompatibles avec la nouvelle lecture des rôles.

Le site expose `/admin` et un raccourci visible uniquement pour une session dont `/me` confirme le rôle administrateur. Toutes les routes `/admin/*` vérifient aussi la session et le rôle dans le Worker : masquer la page ne constitue pas la protection.
- `GET /admin/overview` : compteurs réels.
- `GET /admin/activity?days=7|30|90` : totaux de validations, refus, archivages et suspensions, avec les 100 événements récents de la période. Seules les transitions confirmées sont comptées ; les répétitions du même statut sont ignorées.
- `GET /admin/users`, `/admin/stores`, `/admin/announcements` : 200 éléments maximum, recherche optionnelle par `q`.
- `PATCH /admin/users/ID` : rôle `user`, `seller` ou `admin`, statut `active` ou `suspended` ; la suspension révoque les sessions. Auto-suspension, auto-rétrogradation et suppression du dernier administrateur actif refusées.
- `PATCH /admin/stores/ID` : `pending`, `active` ou `suspended`.
- `PATCH /admin/announcements/ID` : `pending`, `published`, `rejected` ou `archived` ; publier un brouillon retire son indicateur privé.

Après déploiement, tester avec le compte administrateur et un compte ordinaire : le premier charge les trois listes et l’activité, le second reçoit 403 sans données. Effectuer les essais de changement de statut uniquement sur des comptes, boutiques et annonces de test. L’onglet Activité mesure les validations, refus, archivages et suspensions sur 7, 30 ou 90 jours ; l’historique commence après l’activation, sans reconstitution fictive des actions antérieures.

## Console d’administration (migration 0010)

Migration additive `0010_admin_console.sql` : tables `admin_audit_log` et `reports`. Nouvelles routes, toutes protégées par `requireAdmin` sauf `POST /reports` (membre connecté) :

- `GET /admin/stats?period=7|30|90|365` — compteurs réels et séries d’évolution.
- `DELETE /admin/announcements/:id`, `DELETE /admin/stores/:id`, `DELETE /admin/users/:id` (corps `{ "confirm_email": "…" }`).
- `POST /admin/bulk-delete` — `{ "type": "announcements" | "stores", "ids": [...] }`, 50 maximum.
- `POST /reports`, `GET /admin/reports?status=open|resolved|dismissed|all`, `PATCH /admin/reports/:id`.
- `GET /admin/audit` — 100 dernières opérations sensibles.

Les suppressions nettoient D1 (cascade) puis les photos R2 qui ne sont plus référencées. Appliquer la migration **avant** de déployer : les changements de rôle écrivent dans `admin_audit_log`.

## Accès admin temporaire (sans partage de mot de passe)

La personne se connecte avec **son propre compte**. Après la migration 0011 et le déploiement :

```powershell
cd cloudflare/api
npm run admin:temporary-role -- grant email@exemple.com 2   # 1 à 24 heures (2 par défaut)
npm run admin:temporary-role -- revoke email@exemple.com    # retrait immédiat
```

Le rôle cesse d'agir dès son expiration (contrôle à chaque requête) et la ligne est supprimée par le cron toutes les 10 minutes. Un admin permanent n'est jamais modifié ; aucun compte n'est créé.
