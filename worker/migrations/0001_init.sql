-- Steam profile cache: refreshed at most once per hour per id (fetched_at, epoch ms).
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  avatar TEXT,
  fetched_at INTEGER NOT NULL
);

-- Minutes played per player and day (YYYY-MM-DD in Europe/Berlin).
CREATE TABLE activity (
  id TEXT NOT NULL,
  day TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  PRIMARY KEY (id, day)
);

-- Lifetime totals per player.
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  total_minutes INTEGER NOT NULL,
  last_seen TEXT NOT NULL
);

-- Staff list in the order the server reported it; replaced as a whole.
CREATE TABLE staff (
  pos INTEGER PRIMARY KEY,
  id TEXT NOT NULL,
  grp TEXT NOT NULL
);
