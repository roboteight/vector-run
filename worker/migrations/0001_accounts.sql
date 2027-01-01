-- Players who chose to sign in: Google's ID number for them, and their progress. No name, email address or picture.
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  sub TEXT NOT NULL UNIQUE,
  data TEXT NOT NULL,
  rev INTEGER NOT NULL,
  seen INTEGER NOT NULL
);
-- Where they're signed in: a fingerprint of the cookie, never the cookie itself.
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY,
  player TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_player ON sessions (player);
