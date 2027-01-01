-- Whoever reports can choose that the managers get it at once: see ../urgent.ts. Such a report never has a locked_day,
-- so it shows from the start. The night tells them about it too, unless an email has got there before that.
ALTER TABLE organizations ADD COLUMN alerted INTEGER NOT NULL DEFAULT 0; -- emails about those today, for the limit
CREATE TRIGGER report_urgent AFTER INSERT ON reports WHEN NEW.locked_day IS NULL BEGIN
  UPDATE organizations SET has_news = 1, reports_version = lower(hex(randomblob(16)))
  WHERE id = NEW.organization;
END;
