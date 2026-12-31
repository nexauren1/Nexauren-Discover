-- Rotating OAuth refresh tokens for persistent MCP client sessions.
ALTER TABLE mcp_oauth_tokens ADD COLUMN token_family_id TEXT;
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_tokens_family ON mcp_oauth_tokens(token_family_id);

CREATE TABLE IF NOT EXISTS mcp_oauth_token_families (
  token_family_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  scope TEXT NOT NULL,
  absolute_expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_token_families_revoked ON mcp_oauth_token_families(revoked_at,absolute_expires_at);

CREATE TABLE IF NOT EXISTS mcp_oauth_refresh_tokens (
  token_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  scope TEXT NOT NULL,
  token_family_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  absolute_expires_at TEXT NOT NULL,
  used_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_refresh_tokens_family ON mcp_oauth_refresh_tokens(token_family_id);
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_refresh_tokens_expiry ON mcp_oauth_refresh_tokens(expires_at,absolute_expires_at);
