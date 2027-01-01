-- How much the managers have written about each report, in bytes. Null while it waits for the morning, as they can't see
-- it yet. The database takes its time with every report that it looks up, and does one thing at a time. So counting and
-- adding up would make everyone else wait, but this index has all that it takes: see ../phone.ts and ../reports.ts.
ALTER TABLE reports ADD COLUMN written INTEGER DEFAULT 0;
UPDATE reports SET written = iif(
  locked_day IS NULL,
  coalesce(octet_length(sealed_state), 0) + coalesce(octet_length(sealed_note), 0),
  NULL
);
CREATE INDEX written_of ON reports(organization, written);
