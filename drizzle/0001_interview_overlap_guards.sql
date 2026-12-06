CREATE TRIGGER interviews_no_overlap_insert
BEFORE INSERT ON interviews
WHEN NEW.status = 'confirmed'
BEGIN
  SELECT RAISE(ABORT, 'interview_overlap') WHERE EXISTS (
    SELECT 1 FROM interviews
    WHERE member_id = NEW.member_id AND status = 'confirmed'
      AND start < NEW.end AND end > NEW.start
  );
END;
--> statement-breakpoint
CREATE TRIGGER interviews_no_overlap_update
BEFORE UPDATE OF member_id, start, end, status ON interviews
WHEN NEW.status = 'confirmed'
BEGIN
  SELECT RAISE(ABORT, 'interview_overlap') WHERE EXISTS (
    SELECT 1 FROM interviews
    WHERE id != NEW.id AND member_id = NEW.member_id AND status = 'confirmed'
      AND start < NEW.end AND end > NEW.start
  );
END;
