ALTER TABLE poll_totals ADD COLUMN closed INTEGER NOT NULL DEFAULT 0;

-- Closing a poll deletes its receipts and keeps the totals.
CREATE TRIGGER close_poll AFTER UPDATE OF closed ON poll_totals
WHEN NEW.closed = 1
BEGIN
  DELETE FROM poll_receipts WHERE vote_id = NEW.vote_id;
END;

-- Without receipts every visitor could vote again, so a closed poll takes no new ones.
CREATE TRIGGER keep_closed_poll BEFORE INSERT ON poll_receipts
WHEN (SELECT closed FROM poll_totals WHERE vote_id = NEW.vote_id) = 1
BEGIN
  SELECT RAISE(IGNORE);
END;
