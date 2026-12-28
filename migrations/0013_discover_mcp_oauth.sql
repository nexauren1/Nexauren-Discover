-- OAuth 2.1 state for the Nexauren Discover MCP authorization server.
-- Store only SHA-256 hashes of authorization codes and access tokens.
CREATE TABLE IF NOT EXISTS discover_mcp_oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_name TEXT NOT NULL,
  redirect_uris_json TEXT NOT NULL,
  token_endpoint_auth_method TEXT NOT NULL DEFAULT 'none',
  grant_types_json TEXT NOT NULL DEFAULT '["authorization_code","refresh_token"]',
  response_types_json TEXT NOT NULL DEFAULT '["code"]',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS discover_mcp_oauth_codes (
  code_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL CHECK (code_challenge_method = 'S256'),
  user_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES discover_mcp_oauth_clients(client_id)
);

CREATE TABLE IF NOT EXISTS discover_mcp_oauth_tokens (
  token_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES discover_mcp_oauth_clients(client_id)
);

CREATE INDEX IF NOT EXISTS idx_discover_mcp_oauth_codes_expiry
  ON discover_mcp_oauth_codes(expires_at);
CREATE INDEX IF NOT EXISTS idx_discover_mcp_oauth_tokens_user
  ON discover_mcp_oauth_tokens(user_id, expires_at);
