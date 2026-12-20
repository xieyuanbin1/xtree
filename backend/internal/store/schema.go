package store

const tablesSchema = `
CREATE TABLE IF NOT EXISTS canvases (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS persons (
  id          TEXT PRIMARY KEY,
  canvas_id   TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  avatar_url  TEXT,
  gender      TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male','female','unknown')),
  birth_date  TEXT,
  birth_calendar TEXT NOT NULL DEFAULT 'solar' CHECK (birth_calendar IN ('solar','lunar')),
  birth_leap_month INTEGER NOT NULL DEFAULT 0,
  death_date  TEXT,
  is_deceased INTEGER NOT NULL DEFAULT 0,
  address     TEXT,
  occupation  TEXT,
  pos_x       REAL NOT NULL DEFAULT 0,
  pos_y       REAL NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
  id              TEXT PRIMARY KEY,
  canvas_id       TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  type            TEXT NOT NULL CHECK (type IN ('spouse','parent_child')),
  from_person_id  TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  to_person_id    TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  is_divorced     INTEGER NOT NULL DEFAULT 0,
  marriage_date   TEXT,
  divorce_date    TEXT,
  parent_type     TEXT CHECK (parent_type IN ('biological','adoptive')),
  parent_role     TEXT CHECK (parent_role IN ('father','mother')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  CHECK (from_person_id <> to_person_id),
  UNIQUE (type, from_person_id, to_person_id)
);
`

const indexesSchema = `
CREATE INDEX IF NOT EXISTS idx_persons_canvas ON persons(canvas_id);
CREATE INDEX IF NOT EXISTS idx_rel_canvas ON relationships(canvas_id);
CREATE INDEX IF NOT EXISTS idx_rel_from ON relationships(from_person_id);
CREATE INDEX IF NOT EXISTS idx_rel_to ON relationships(to_person_id);
`

const schema = tablesSchema + indexesSchema
