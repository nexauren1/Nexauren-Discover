CREATE TABLE IF NOT EXISTS discover_mcp_oauth_requests (
  request_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  state TEXT,
  code_challenge TEXT NOT NULL,
  scope TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (client_id) REFERENCES discover_mcp_oauth_clients(client_id)
);
CREATE INDEX IF NOT EXISTS idx_discover_mcp_oauth_requests_expiry
  ON discover_mcp_oauth_requests(expires_at);
