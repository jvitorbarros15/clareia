CREATE TABLE poll_receipts (
  vote_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  choice TEXT NOT NULL CHECK (choice IN ('yes', 'no')),
  PRIMARY KEY (vote_id, token_hash)
) WITHOUT ROWID;

CREATE TABLE poll_totals (
  vote_id TEXT PRIMARY KEY NOT NULL,
  yes INTEGER NOT NULL,
  no INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TRIGGER tally_poll_receipt AFTER INSERT ON poll_receipts
BEGIN
  INSERT INTO poll_totals (vote_id, yes, no)
  VALUES (NEW.vote_id, NEW.choice = 'yes', NEW.choice = 'no')
  ON CONFLICT (vote_id) DO UPDATE SET
    yes = yes + excluded.yes,
    no = no + excluded.no;
END;
