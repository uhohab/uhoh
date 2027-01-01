-- The managers see a new report the next morning, together with all others from that day. Otherwise someone who keeps
-- looking could see when it came in, and perhaps guess who sent it. So until then nothing that they get may change, not
-- even reports_version.
ALTER TABLE reports ADD COLUMN locked_day TEXT; -- the day it was sent, until it shows. Then null: see ../nightly.ts
CREATE INDEX hidden_reports ON reports(id) WHERE locked_day IS NOT NULL;

DROP TRIGGER report_changed;
CREATE TRIGGER report_changed AFTER UPDATE ON reports WHEN NEW.locked_day IS NULL BEGIN
  UPDATE organizations SET reports_version = lower(hex(randomblob(16))) WHERE id = NEW.organization;
END;

-- What is news is that reports show, and only the night does that, before it sends the emails. So none can come in
-- between, and a yes or no is enough.
DROP TRIGGER report_news;
ALTER TABLE organizations DROP COLUMN news_version;
ALTER TABLE organizations ADD COLUMN has_news INTEGER NOT NULL DEFAULT 0; -- 1 until a manager has been told
CREATE TRIGGER report_shown AFTER UPDATE OF locked_day ON reports
WHEN OLD.locked_day IS NOT NULL AND NEW.locked_day IS NULL BEGIN
  UPDATE organizations SET has_news = 1 WHERE id = NEW.organization;
END;
