-- How many reports are open, fixed and deleted, as everyone with the sticker sees it. Only counted on Monday mornings:
-- see ../nightly.ts. Nobody has been told any of it before the first one.
ALTER TABLE organizations ADD COLUMN seen_open INTEGER NOT NULL DEFAULT 0;
ALTER TABLE organizations ADD COLUMN seen_fixed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE organizations ADD COLUMN seen_deleted INTEGER NOT NULL DEFAULT 0;
ALTER TABLE organizations ADD COLUMN gone INTEGER NOT NULL DEFAULT 0; -- fixed ones that the night removed after a year
