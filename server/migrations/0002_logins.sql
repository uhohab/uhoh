-- Codes that only work in the browser that asked for them, and logins that end when nobody uses them. What was here
-- lasts for hours at most, so everyone has to log in once more, and that is all.

DROP TABLE login_codes;
CREATE TABLE login_codes (
  email_hash TEXT NOT NULL,
  browser_hash TEXT NOT NULL,           -- the random token of the browser that asked: see ../login.ts
  is_known INTEGER NOT NULL,            -- 1 when this address has been logged in to there before
  code_hash TEXT NOT NULL,
  terms_hash TEXT,                      -- the version accepted at signup, null for a regular login
  sent INTEGER NOT NULL DEFAULT 1,      -- how many codes the address has got from there since last night
  tries INTEGER NOT NULL DEFAULT 0,
  expires INTEGER NOT NULL,
  PRIMARY KEY (email_hash, browser_hash)
) STRICT, WITHOUT ROWID;

DROP TABLE sessions;
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  manager TEXT NOT NULL REFERENCES managers(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL,             -- a day after they logged in, whatever they do
  unused_until INTEGER NOT NULL         -- when it ends if nobody uses it. Moves on for as long as someone does
) STRICT, WITHOUT ROWID;
CREATE INDEX sessions_of ON sessions(manager);
