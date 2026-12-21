package store

const personsTableSchema = `
CREATE TABLE IF NOT EXISTS persons (
  id          TEXT PRIMARY KEY,
  canvas_id   TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  avatar_url  TEXT,
  gender      TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male','female','unknown')),
  genealogy_name TEXT,
  courtesy_name  TEXT,
  aliases        TEXT,
  birth_date  TEXT,
  birth_calendar TEXT NOT NULL DEFAULT 'solar' CHECK (birth_calendar IN ('solar','lunar')),
  birth_leap_month INTEGER NOT NULL DEFAULT 0,
  birth_date_approx INTEGER NOT NULL DEFAULT 0,
  birth_time TEXT,
  death_date  TEXT,
  death_calendar TEXT NOT NULL DEFAULT 'solar' CHECK (death_calendar IN ('solar','lunar')),
  death_leap_month INTEGER NOT NULL DEFAULT 0,
  death_date_approx INTEGER NOT NULL DEFAULT 0,
  death_time TEXT,
  is_deceased INTEGER NOT NULL DEFAULT 0,
  address     TEXT,
  address_lat REAL,
  address_lng REAL,
  native_place TEXT,
  birth_place  TEXT,
  death_place  TEXT,
  burial_place TEXT,
  rank_in_family TEXT,
  generation_name TEXT,
  branch TEXT,
  generation_number INTEGER,
  occupation  TEXT,
  education   TEXT,
  title       TEXT,
  achievements TEXT,
  bio         TEXT,
  notes       TEXT,
  phone       TEXT,
  wechat      TEXT,
  email       TEXT,
  tags_json   TEXT NOT NULL DEFAULT '[]',
  pos_x       REAL NOT NULL DEFAULT 0,
  pos_y       REAL NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
`

const relationshipsTableSchema = `
CREATE TABLE IF NOT EXISTS relationships (
  id              TEXT PRIMARY KEY,
  canvas_id       TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('spouse','parent_child')),
  from_person_id  TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  to_person_id    TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  is_divorced     INTEGER NOT NULL DEFAULT 0,
  marriage_date   TEXT,
  divorce_date    TEXT,
  parent_type     TEXT CHECK (parent_type IN ('biological','adoptive','step','foster','heir')),
  parent_role     TEXT CHECK (parent_role IN ('father','mother')),
  child_order     INTEGER,
  spouse_order    INTEGER,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  CHECK (from_person_id <> to_person_id),
  UNIQUE (type, from_person_id, to_person_id)
);
`

const recordsTablesSchema = `
CREATE TABLE IF NOT EXISTS person_events (
  id          TEXT PRIMARY KEY,
  canvas_id   TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  person_id   TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('migration','marriage','education','career','honor','other')),
  title       TEXT NOT NULL,
  event_date  TEXT,
  location    TEXT,
  description TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS person_sources (
  id          TEXT PRIMARY KEY,
  canvas_id   TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  person_id   TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('genealogy','oral','inscription','certificate','archive','other')),
  title       TEXT NOT NULL,
  provider    TEXT,
  reliability TEXT NOT NULL DEFAULT 'medium' CHECK (reliability IN ('high','medium','low')),
  description TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS person_media (
  id          TEXT PRIMARY KEY,
  canvas_id   TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  person_id   TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  media_type  TEXT NOT NULL CHECK (media_type IN ('image','document')),
  title       TEXT,
  url         TEXT NOT NULL,
  file_name   TEXT,
  mime_type   TEXT,
  size_bytes  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
`

const tablesSchema = `
CREATE TABLE IF NOT EXISTS canvases (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
` + personsTableSchema + relationshipsTableSchema + recordsTablesSchema

const indexesSchema = `
CREATE INDEX IF NOT EXISTS idx_persons_canvas ON persons(canvas_id);
CREATE INDEX IF NOT EXISTS idx_rel_canvas ON relationships(canvas_id);
CREATE INDEX IF NOT EXISTS idx_rel_from ON relationships(from_person_id);
CREATE INDEX IF NOT EXISTS idx_rel_to ON relationships(to_person_id);
CREATE INDEX IF NOT EXISTS idx_event_canvas ON person_events(canvas_id);
CREATE INDEX IF NOT EXISTS idx_event_person ON person_events(person_id);
CREATE INDEX IF NOT EXISTS idx_source_canvas ON person_sources(canvas_id);
CREATE INDEX IF NOT EXISTS idx_source_person ON person_sources(person_id);
CREATE INDEX IF NOT EXISTS idx_media_canvas ON person_media(canvas_id);
CREATE INDEX IF NOT EXISTS idx_media_person ON person_media(person_id);
`

const schema = tablesSchema + indexesSchema
