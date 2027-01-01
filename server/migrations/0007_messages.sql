-- How many messages have been sent with the form on the start page, so that nobody can use up the emails we can send:
-- see ../message.ts. Only the count is saved, and never a message.
CREATE TABLE messages (
  day TEXT PRIMARY KEY,
  sent INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
