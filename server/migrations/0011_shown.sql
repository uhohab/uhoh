-- Finds the reports that the managers can see without looking at those that wait for the morning: see ../reports.ts.
CREATE INDEX shown_of ON reports(organization, id) WHERE locked_day IS NULL;
