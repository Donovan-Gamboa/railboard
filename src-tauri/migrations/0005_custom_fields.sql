-- Dad's own fields (spec §3). Values live in jobs.custom as { "<field id>": value }; an empty value has no key.
ALTER TABLE jobs ADD COLUMN custom TEXT NOT NULL DEFAULT '{}';

-- AUTOINCREMENT: an id is never reused, so a removed field's leftovers can never show under a new one.
CREATE TABLE custom_fields (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL UNIQUE COLLATE NOCASE,
  type TEXT NOT NULL CHECK (type IN ('text', 'number', 'date', 'yesno'))
);
