ALTER TABLE poll_totals ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

DROP TRIGGER tally_poll_receipt;

CREATE TRIGGER tally_poll_receipt AFTER INSERT ON poll_receipts
BEGIN
  INSERT INTO poll_totals (vote_id, yes, no, revision)
  VALUES (NEW.vote_id, NEW.choice = 'yes', NEW.choice = 'no', 1)
  ON CONFLICT (vote_id) DO UPDATE SET
    yes = yes + excluded.yes,
    no = no + excluded.no,
    revision = revision + 1;
END;

CREATE TRIGGER move_poll_receipt AFTER UPDATE OF choice ON poll_receipts
WHEN OLD.choice <> NEW.choice
BEGIN
  UPDATE poll_totals SET
    yes = yes + (NEW.choice = 'yes') - (OLD.choice = 'yes'),
    no = no + (NEW.choice = 'no') - (OLD.choice = 'no'),
    revision = revision + 1
  WHERE vote_id = NEW.vote_id;
END;
