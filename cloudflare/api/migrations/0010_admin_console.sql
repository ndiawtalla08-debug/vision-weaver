-- Console d'administration : journal de sécurité et signalements. Migration additive : aucune donnée existante n'est modifiée.
PRAGMA foreign_keys = ON;

-- Journal des opérations sensibles (suppressions, rôles, signalements). Sans clé étrangère pour survivre aux suppressions.
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  label TEXT,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log(created_at DESC);

-- Signalements envoyés par les membres connectés.
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('announcement','store','user')),
  entity_id TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('fraud','inappropriate','duplicate','wrong_category','other')),
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','dismissed')),
  resolved_by TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reports_status_created ON reports(status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_open_unique
  ON reports(reporter_id, entity_type, entity_id) WHERE status = 'open';
