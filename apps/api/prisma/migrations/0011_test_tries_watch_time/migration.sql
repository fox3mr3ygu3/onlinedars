-- Free-size tests, 3 tries per test with a rewatch, and a minimum watch time.
-- Expand step: only new columns with defaults and looser triggers.
ALTER TABLE "LessonProgress" ADD COLUMN "watchedSeconds" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "LessonProgress" ADD COLUMN "lastWatchAt" TIMESTAMP(3);
ALTER TABLE "LessonProgress" ADD COLUMN "rewatchFrom" TIMESTAMP(3);

-- Attempts made before the limit existed don't use up tries.
ALTER TABLE "PracticeAttempt" ADD COLUMN "triesReset" BOOLEAN NOT NULL DEFAULT false;
UPDATE "PracticeAttempt" SET "triesReset" = true;

-- Admins decide how many question sets and questions a test has.
DROP TRIGGER practice_limit_per_lesson ON "Practice";
DROP FUNCTION enforce_practice_limit();
DROP TRIGGER question_limit_per_practice ON "Question";
DROP FUNCTION enforce_question_limit();

-- A test can be switched on as soon as it has a question.
CREATE OR REPLACE FUNCTION enforce_test_complete() RETURNS trigger AS $$
BEGIN
  IF NEW."testEnabled" AND (TG_OP = 'INSERT' OR NOT OLD."testEnabled") AND NOT EXISTS (
    SELECT 1 FROM "Practice" p JOIN "Question" q ON q."practiceId" = p."id"
    WHERE CASE WHEN TG_TABLE_NAME = 'Lesson'
      THEN p."lessonId" = NEW."id" ELSE p."moduleId" = NEW."id" END
  ) THEN
    RAISE EXCEPTION 'TEST_INCOMPLETE: test of % % has no questions', TG_TABLE_NAME, NEW."id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
