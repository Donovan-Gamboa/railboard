CREATE TABLE jobs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  job_number      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  name            TEXT    NOT NULL,
  phone           TEXT    NOT NULL DEFAULT '',
  address         TEXT    NOT NULL DEFAULT '',
  sign_off_date   TEXT,
  production_date TEXT    NOT NULL,
  price_cents     INTEGER CHECK (price_cents IS NULL OR price_cents >= 0),
  notes           TEXT    NOT NULL DEFAULT '',
  status          TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  completed_at    TEXT,
  install_by      TEXT,
  no_limit        INTEGER NOT NULL DEFAULT 0 CHECK (no_limit IN (0, 1)),
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
