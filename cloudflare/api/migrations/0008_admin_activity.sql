-- Journal analytique des modérations confirmées. Migration additive : aucune donnée existante n'est modifiée.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admin_activity_events (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('user','store','announcement')),
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('validation','rejection','archival','suspension')),
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_admin_activity_created
  ON admin_activity_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_action_created
  ON admin_activity_events(action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_actor_created
  ON admin_activity_events(actor_id, created_at DESC);
