-- Optional tests. A lesson no longer needs 4 practices × 6 questions to be published; a test is
-- switched on per lesson and/or at the end of a module, and only a complete test can be on.
-- Expand step: new columns with defaults and a relaxed NOT NULL, so the previous app version
-- keeps working after a rollback.
ALTER TABLE "Module" ADD COLUMN "testEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Lesson" ADD COLUMN "testEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Practice" ALTER COLUMN "lessonId" DROP NOT NULL;
ALTER TABLE "Practice" ADD COLUMN "moduleId" TEXT;
ALTER TABLE "Practice" ADD CONSTRAINT "Practice_moduleId_fkey"
  FOREIGN KEY ("moduleId") REFERENCES "Module"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "Practice_moduleId_position_idx" ON "Practice"("moduleId", "position");
ALTER TABLE "Practice" ADD CONSTRAINT "Practice_owner_check"
  CHECK (num_nonnulls("lessonId", "moduleId") = 1);

-- Every lesson that already has a complete test keeps it switched on.
UPDATE "Lesson" l SET "testEnabled" = true
WHERE (SELECT count(*) FROM "Practice" p WHERE p."lessonId" = l."id") = 4
  AND NOT EXISTS (
    SELECT 1 FROM "Practice" p
    WHERE p."lessonId" = l."id"
      AND (SELECT count(*) FROM "Question" q WHERE q."practiceId" = p."id") <> 6
  );

-- At most 4 practices per test, for both kinds of owner. Locks the owner row so concurrent
-- inserts can't both see 3.
CREATE OR REPLACE FUNCTION enforce_practice_limit() RETURNS trigger AS $$
DECLARE
  n integer;
BEGIN
  IF TG_OP = 'UPDATE'
    AND NEW."lessonId" IS NOT DISTINCT FROM OLD."lessonId"
    AND NEW."moduleId" IS NOT DISTINCT FROM OLD."moduleId" THEN
    RETURN NEW;
  END IF;
  IF NEW."lessonId" IS NOT NULL THEN
    PERFORM 1 FROM "Lesson" WHERE "id" = NEW."lessonId" FOR UPDATE;
    SELECT count(*) INTO n FROM "Practice" WHERE "lessonId" = NEW."lessonId";
  ELSE
    PERFORM 1 FROM "Module" WHERE "id" = NEW."moduleId" FOR UPDATE;
    SELECT count(*) INTO n FROM "Practice" WHERE "moduleId" = NEW."moduleId";
  END IF;
  IF n >= 4 THEN
    RAISE EXCEPTION 'LESSON_PRACTICE_LIMIT: test of % already has 4 practices',
      COALESCE(NEW."lessonId", NEW."moduleId")
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER practice_limit_per_lesson ON "Practice";
CREATE TRIGGER practice_limit_per_lesson
  BEFORE INSERT OR UPDATE OF "lessonId", "moduleId" ON "Practice"
  FOR EACH ROW EXECUTE FUNCTION enforce_practice_limit();

-- Publishing a lesson needs no test any more; switching a test on needs a complete one.
DROP TRIGGER lesson_publish_requires_complete ON "Lesson";
DROP FUNCTION enforce_lesson_publish_complete();

CREATE FUNCTION enforce_test_complete() RETURNS trigger AS $$
DECLARE
  practices integer;
  incomplete integer;
BEGIN
  IF NEW."testEnabled" AND (TG_OP = 'INSERT' OR NOT OLD."testEnabled") THEN
    SELECT count(*), count(*) FILTER (
      WHERE (SELECT count(*) FROM "Question" q WHERE q."practiceId" = p."id") <> 6
    ) INTO practices, incomplete
    FROM "Practice" p
    WHERE CASE WHEN TG_TABLE_NAME = 'Lesson'
      THEN p."lessonId" = NEW."id" ELSE p."moduleId" = NEW."id" END;
    IF practices <> 4 OR incomplete <> 0 THEN
      RAISE EXCEPTION 'TEST_INCOMPLETE: test of % % needs 4 practices x 6 questions',
        TG_TABLE_NAME, NEW."id"
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER lesson_test_requires_complete
  BEFORE INSERT OR UPDATE OF "testEnabled" ON "Lesson"
  FOR EACH ROW EXECUTE FUNCTION enforce_test_complete();
CREATE TRIGGER module_test_requires_complete
  BEFORE INSERT OR UPDATE OF "testEnabled" ON "Module"
  FOR EACH ROW EXECUTE FUNCTION enforce_test_complete();
