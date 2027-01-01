-- Everything we save. The rule: whatever leaks from here can't be read. So each column holds a random id, a
-- hash, a public key, a locked text or a number, and never words, names, addresses or the day of a report. The
-- server has no key to what comes in sealed, so it only checks the form of it and of a key: see ../check.ts. The
-- phone makes the id of a report, and only its form is checked too. Someone who wants to can write other text in
-- those forms.
-- "sealed" is locked with a key that we don't have. "locked" is locked with the server's own secret, which isn't in the
-- database: only for the little that the server has to know. Both use lib/seal.ts.
-- WITHOUT ROWID and random ids, so the table doesn't show in which order the reports came.

CREATE TABLE organizations (
  id TEXT PRIMARY KEY,                  -- on the sticker
  public_key TEXT UNIQUE,               -- locks reports, for one organization only; null until a manager makes a key
  sealed_keyring TEXT,                  -- what opens the public notes, and the keys from before this one
  old_keys TEXT NOT NULL DEFAULT '[]',  -- the public keys from before, as a JSON list: none of them can come back
  deleted INTEGER NOT NULL DEFAULT 0,   -- how many reports the managers have deleted
  news_version TEXT,                   -- random for each new report, null once a manager has been told
  reports_version TEXT,                -- changes on every write, so an export can detect a change between pages
  unfinished_until INTEGER,            -- the next cleanup after 24 hours, cleared on the first key
  locked_terms TEXT,                    -- which wording was accepted, and which day: with that, someone might guess who it is
  is_closed INTEGER NOT NULL DEFAULT 0, -- 1 when we have shut it out
  sealed_customer TEXT                  -- its name and a contact person: see lib/customers.ts
) STRICT, WITHOUT ROWID;

CREATE TABLE managers (
  id TEXT PRIMARY KEY,
  organization TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email_hash TEXT NOT NULL UNIQUE,      -- to find them when they log in
  locked_contact TEXT NOT NULL,         -- their email address and language: for our emails, and for the list of managers
  has_notice INTEGER NOT NULL DEFAULT 0 -- 1 when they get the text of Email.notice next morning
) STRICT, WITHOUT ROWID;
CREATE INDEX managers_of ON managers(organization);

CREATE TABLE invites (
  token_hash TEXT PRIMARY KEY,
  organization TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE login_codes (
  email_hash TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  terms_hash TEXT,                      -- the version accepted at signup, null for a regular login
  sent INTEGER NOT NULL DEFAULT 1,      -- how many codes the address has got since last night
  tries INTEGER NOT NULL DEFAULT 0,
  expires INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  manager TEXT NOT NULL REFERENCES managers(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
) STRICT, WITHOUT ROWID;

CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  organization TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  sealed TEXT NOT NULL,                 -- what the phone sent; never changed
  sealed_state TEXT,                    -- what the managers have done: comments, the public note, fixed or not
  sealed_note TEXT,                     -- the public note once more, for those who have the sticker
  locked_expiry TEXT,                   -- the day it is removed, if it is fixed
  version TEXT                          -- new and random at every change, so two managers can't undo each other's
) STRICT, WITHOUT ROWID;
CREATE INDEX reports_of ON reports(organization);

-- Only an insert counts, never a retry. The night can then tell whether more came in while it sent the emails,
-- without keeping a count, a time or the id of the latest report.
CREATE TRIGGER report_news AFTER INSERT ON reports BEGIN
  UPDATE organizations SET news_version = lower(hex(randomblob(16))),
    reports_version = lower(hex(randomblob(16))) WHERE id = NEW.organization;
END;
CREATE TRIGGER report_changed AFTER UPDATE ON reports BEGIN
  UPDATE organizations SET reports_version = lower(hex(randomblob(16))) WHERE id = NEW.organization;
END;
CREATE TRIGGER report_removed AFTER DELETE ON reports BEGIN
  UPDATE organizations SET reports_version = lower(hex(randomblob(16))) WHERE id = OLD.organization;
END;

-- Cancel invitations only if a manager actually left. A repeated request must leave later invites alone.
CREATE TRIGGER manager_removed AFTER DELETE ON managers BEGIN
  DELETE FROM invites WHERE organization = OLD.organization;
END;

-- Export this table before a restore and import it afterwards, or organizations that left come back. Importing an ID
-- that was already removed is harmless. No addresses or messages survive deletion.
CREATE TABLE departures (
  organization TEXT PRIMARY KEY ON CONFLICT IGNORE,
  expires INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE TRIGGER leave AFTER INSERT ON departures BEGIN
  DELETE FROM organizations WHERE id = NEW.organization;
END;
