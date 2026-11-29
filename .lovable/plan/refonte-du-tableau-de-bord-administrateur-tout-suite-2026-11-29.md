# Refonte du tableau de bord administrateur TOUT∞SUITE

Votre demande est très vaste. Je propose de la réaliser en 3 étapes, chacune testée et enregistrée, sans toucher aux données existantes, aux secrets ni à la configuration Cloudflare.

## Étape 1 — Nouveau design et chiffres réels
- Menu latéral rétractable (logo, profil admin, rôle, déconnexion), version téléphone en tiroir.
- Rubriques : Dashboard, Utilisateurs, Boutiques, Annonces, Catégories, Messages, Favoris, Modération, Activité, Paramètres, Sécurité. « Transactions » affichée comme non disponible (aucun paiement réel configuré).
- Fond clair, accents noir et doré, cartes de statistiques, graphiques d’évolution (jour / semaine / mois / année) calculés depuis D1 uniquement.
- Les onglets actuels (utilisateurs, boutiques, annonces, activité) sont conservés et intégrés.

## Étape 2 — Gestion complète et suppression définitive
- Annonces : recherche (titre, auteur, téléphone, catégorie, ville), filtres statut/date, tri date/prix, pagination, photos, vues, menu d’actions (voir, publier, suspendre, refuser, restaurer, supprimer), sélection multiple.
- Utilisateurs : tableau complet, profil détaillé, suspension/réactivation/blocage, suppression avec choix (annonces, boutiques, tout) et double confirmation.
- Boutiques : actions complètes et suppression avec choix du sort des annonces.
- Toute suppression est faite par l’API Cloudflare : D1 nettoyé (favoris, messages, sessions), photos R2 supprimées si plus utilisées, action inscrite au journal. Protections : impossible de se supprimer soi-même ou de supprimer le dernier administrateur.

## Étape 3 — Modération et journal
- Bouton « Signaler » sur les annonces/boutiques, espace Modération avec motifs, compteur de signalements non traités, « marquer comme traité ».
- Journal étendu : suppressions, rôles, connexions administrateur, paramètres.

## Détails techniques
- Worker : nouvelles routes dans `admin.ts` (`/admin/stats?period=`, `/admin/announcements` paginé, `DELETE /admin/{announcements,users,stores}/:id`, `POST /admin/bulk-delete`, `/admin/reports`), contrôle du rôle admin côté Worker sur chacune.
- Migrations additives uniquement : `0010_reports.sql` (signalements), `0011_admin_extras.sql` (statut « bloqué », dernière activité) — aucune table supprimée.
- Frontend : découpage de `admin-dashboard.tsx` en modules par rubrique, nouvelles fonctions serveur et schémas, tests Vitest pour chaque règle de suppression et de droits.
- Activation réelle : migrations distantes puis déploiement du Worker et du site, comme les étapes précédentes.
