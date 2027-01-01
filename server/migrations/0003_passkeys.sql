-- Logins with a passkey, and no longer with a code by email. A code only shows that the address belongs to whoever signs
-- up or has an invite. A manager from before this gets a passkey by being invited again: see ../join.ts.

CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,                  -- random: the manager's device makes it
  manager TEXT NOT NULL REFERENCES managers(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,             -- only checks what the device has signed. The other half never leaves it
  locked_made TEXT NOT NULL,            -- when. The first one shows when an organization signed up, as locked_terms does
  used INTEGER NOT NULL DEFAULT 0       -- the last login with it, if it was since last night. Nothing older counts
) STRICT, WITHOUT ROWID;
CREATE INDEX passkeys_of ON passkeys(manager);

DROP TABLE login_codes;
CREATE TABLE login_codes (
  email_hash TEXT NOT NULL,
  browser_hash TEXT NOT NULL,           -- the random token of the browser that asked: see ../login.ts
  code_hash TEXT NOT NULL,
  terms_hash TEXT,                      -- the version accepted at signup, null for an invite
  manager TEXT,                         -- the random id of who they become, once they have typed the code
  sent INTEGER NOT NULL DEFAULT 1,      -- how many codes the address has got from there since last night
  tries INTEGER NOT NULL DEFAULT 0,
  expires INTEGER NOT NULL,
  PRIMARY KEY (email_hash, browser_hash)
) STRICT, WITHOUT ROWID;

DROP TABLE sessions;
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  manager TEXT NOT NULL REFERENCES managers(id) ON DELETE CASCADE,
  passkey TEXT NOT NULL REFERENCES passkeys(id) ON DELETE CASCADE, -- a login ends when its passkey is removed
  expires INTEGER NOT NULL,             -- a day after they logged in, whatever they do
  unused_until INTEGER NOT NULL         -- when it ends if nobody uses it. Moves on for as long as someone does
) STRICT, WITHOUT ROWID;
CREATE INDEX sessions_of ON sessions(manager);
