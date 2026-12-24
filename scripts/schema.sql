-- VoiceCaption OBS overlay persistence.
-- Run this safely in the Neon SQL Editor for the database connected to Vercel.
-- Overlay links do not expire automatically. They remain valid until stopped or replaced.

CREATE TABLE IF NOT EXISTS overlay_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  write_token_hash TEXT NOT NULL UNIQUE,
  settings JSONB NOT NULL,
  snapshot JSONB NOT NULL DEFAULT '{"line":null,"active":false,"updatedAt":0}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'stopped')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

-- Migrate an existing four-hour-expiry schema without dropping session data.
ALTER TABLE overlay_sessions ALTER COLUMN expires_at DROP NOT NULL;
ALTER TABLE overlay_sessions ALTER COLUMN expires_at DROP DEFAULT;
UPDATE overlay_sessions SET expires_at = NULL WHERE status = 'active';

CREATE INDEX IF NOT EXISTS overlay_sessions_expires_at_idx ON overlay_sessions (expires_at);
CREATE INDEX IF NOT EXISTS overlay_sessions_status_expiry_idx ON overlay_sessions (status, expires_at);
