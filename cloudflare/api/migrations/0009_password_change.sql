-- Changement de mot de passe à la première connexion. Les comptes existants restent inchangés.
PRAGMA foreign_keys = ON;

ALTER TABLE users
  ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0
  CHECK (must_change_password IN (0, 1));
