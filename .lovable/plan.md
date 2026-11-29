# Suivi de l’activité administrateur

## Fonctionnalité
- Ajouter un onglet « Activité » dans `/admin`, réservé aux administrateurs.
- Mesurer séparément les validations, refus, archivages et suspensions sur 7, 30 ou 90 jours.
- Afficher le total de la période et les 100 événements récents avec date, administrateur, élément concerné et changement de statut.

## Règles de mesure
- Validation : boutique qui passe de `pending` à `active`, ou annonce qui devient `published`.
- Refus : annonce qui devient `rejected`.
- Archivage : annonce qui devient `archived`.
- Suspension : utilisateur ou boutique qui devient `suspended`.
- Ne pas compter une répétition du même statut, une réactivation, un changement de rôle ou une requête refusée.
- Enregistrer l’événement dans la même opération D1 que la modification confirmée ; conserver l’historique si l’élément est ensuite supprimé.

## Réalisation technique
- Ajouter la migration additive `0008_admin_activity.sql`, sans modifier ni supprimer les données existantes.
- Ajouter `GET /admin/activity?days=7|30|90` et l’écriture des événements dans les routes existantes de `cloudflare/api/src/admin.ts`.
- Étendre les schémas et fonctions serveur d’administration, puis intégrer les compteurs et l’historique à l’onglet Activité.
- Ajouter des tests pour chaque règle de comptage, les doublons, les périodes et les contrôles d’accès, sans supprimer les tests existants.
- Exécuter les tests, la vérification TypeScript et le contrôle de l’aperçu ; le parcours réel nécessitera la migration 0008 et le déploiement de l’API.
