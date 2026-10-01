-- The shop tracks jobs by days in shop only, as the old app did.
ALTER TABLE jobs DROP COLUMN install_by;
ALTER TABLE jobs DROP COLUMN no_limit;
