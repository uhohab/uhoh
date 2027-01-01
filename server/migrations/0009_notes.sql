-- Finds the public notes without looking at every report: see ../phone.ts.
CREATE INDEX notes_of ON reports(organization, id) WHERE sealed_note IS NOT NULL;
