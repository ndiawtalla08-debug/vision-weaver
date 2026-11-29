-- Rôles globaux séparés des comptes. Migration additive : aucune ligne supprimée.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user_roles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','seller','admin')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, role)
);
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id);

-- Reprise unique des rôles existants ; users.role devient seulement un héritage technique.
INSERT OR IGNORE INTO user_roles (id, user_id, role)
SELECT id || '-' || role, id, role FROM users;

-- Administrateur initial validé par le propriétaire du projet ; aucun compte n'est créé.
INSERT OR IGNORE INTO user_roles (id, user_id, role)
SELECT id || '-admin', id, 'admin' FROM users WHERE email = 'admin@toutsuiteannonces.com';
