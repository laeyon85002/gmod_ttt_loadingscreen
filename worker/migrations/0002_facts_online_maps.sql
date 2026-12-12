-- Mishap counters and walked distance ride on the players row the playtime report writes anyway.
ALTER TABLE players ADD COLUMN first_deaths INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN deaths_fall INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN deaths_drown INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN deaths_blast INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN deaths_crowbar INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN teamkills INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN distance_m INTEGER NOT NULL DEFAULT 0;
-- Hits on other humans per player and weapon class.
CREATE TABLE weapon_hits (id TEXT NOT NULL, class TEXT NOT NULL, hits INTEGER NOT NULL,
  PRIMARY KEY (id, class));
-- Player minutes per map (lower case) and month (YYYY-MM, Europe/Berlin).
CREATE TABLE map_minutes (map TEXT NOT NULL, month TEXT NOT NULL, minutes INTEGER NOT NULL,
  PRIMARY KEY (map, month));
-- Humans on the server right now; replaced by every online report (diffed).
CREATE TABLE online (id TEXT PRIMARY KEY);
-- Display names from Enhanced Map Vote (name lower case); replaced by every maps report (diffed).
CREATE TABLE maps (name TEXT PRIMARY KEY, display_name TEXT NOT NULL);
-- Weapon names the server reports (PrintName); added or changed, never replaced as a whole.
CREATE TABLE weapons (class TEXT PRIMARY KEY, name TEXT NOT NULL);
-- Small key/value state, e.g. online_at (epoch ms of the last online report).
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
