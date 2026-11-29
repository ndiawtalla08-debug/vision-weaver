-- Rôles admin temporaires. Migration additive : les rôles existants restent permanents (expires_at NULL).
ALTER TABLE user_roles ADD COLUMN expires_at TEXT;
CREATE INDEX IF NOT EXISTS idx_user_roles_expires ON user_roles(expires_at) WHERE expires_at IS NOT NULL;
