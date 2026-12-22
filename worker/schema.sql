CREATE TABLE IF NOT EXISTS boats (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  secret TEXT NOT NULL,
  created INTEGER NOT NULL,
  arrives INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS boats_live ON boats (status, arrives);
CREATE TABLE IF NOT EXISTS reports (boat TEXT NOT NULL, who TEXT NOT NULL, PRIMARY KEY (boat, who));
CREATE TABLE IF NOT EXISTS hits (key TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
