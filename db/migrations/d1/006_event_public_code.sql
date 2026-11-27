-- Add non-guessable public_code to events for public form URLs
ALTER TABLE events ADD COLUMN public_code TEXT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_events_public_code ON events (public_code);
