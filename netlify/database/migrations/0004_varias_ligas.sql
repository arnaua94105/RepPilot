CREATE TABLE memberships("user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, league TEXT NOT NULL REFERENCES leagues(code) ON DELETE CASCADE, share_at TEXT NOT NULL, PRIMARY KEY("user",league));
CREATE INDEX memberships_league ON memberships(league);
INSERT INTO memberships("user",league,share_at) SELECT id,league,COALESCE(share_at,'2026-01-01T00:00:00.000Z') FROM users WHERE league IS NOT NULL;
