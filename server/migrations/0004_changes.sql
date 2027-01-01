-- All managers get an email when something important changes, such as the key. This counts those emails since last
-- night: see ../changes.ts.
ALTER TABLE organizations ADD COLUMN told INTEGER NOT NULL DEFAULT 0;
