# Mot de passe temporaire et changement sécurisé

## Parcours
- Permettre à tout compte connecté de changer son mot de passe depuis « Mon compte » avec l’ancien mot de passe, le nouveau mot de passe et sa confirmation.
- Pour un compte initialisé avec un mot de passe temporaire, afficher le changement comme obligatoire à la première connexion et conserver l’accès à la déconnexion.
- Ne jamais enregistrer le mot de passe temporaire ou définitif en clair dans le code, la base, les journaux ou l’interface.

## API et données
- Ajouter une migration additive avec l’indicateur `must_change_password`, désactivé par défaut pour tous les comptes existants.
- Ajouter `POST /auth/change-password` : session obligatoire, vérification de l’ancien mot de passe, validation du nouveau, hachage PBKDF2 avec un nouveau sel, puis désactivation de l’indicateur.
- Révoquer les autres sessions après le changement tout en conservant la session courante.
- Retourner l’indicateur dans la session et le profil, sans exposer les hachages ni les sels.
- Préparer séparément l’initialisation manuelle du compte confirmé par l’utilisateur ; ne créer aucun compte et ne modifier aucun mot de passe réel sans action explicite.

## Vérifications
- Tester l’ancien mot de passe incorrect, les nouveaux mots de passe invalides, la confirmation, le changement confirmé, la conservation de la session courante et la révocation des autres sessions.
- Tester que les comptes existants ne sont pas marqués comme devant changer leur mot de passe.
- Vérifier l’aperçu déconnecté et le formulaire ; le parcours réel restera soumis à la migration et au déploiement de l’API.
