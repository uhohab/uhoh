-- All managers get an email when someone new joins, and it says who invited them: see ../changes.ts.
ALTER TABLE invites ADD COLUMN made_by TEXT; -- the random ID of a manager, null if it was us: see ../scripts/invite.ts
