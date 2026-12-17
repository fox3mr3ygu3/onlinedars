-- A module test may draw random questions from the module's lesson tests.
-- Expand step: one new column with a default and a looser trigger, so the previous app version
-- keeps working after a rollback (it ignores the column and never sets it).
ALTER TABLE "Practice" ADD COLUMN "randomQuestionCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Practice" ADD CONSTRAINT "Practice_randomQuestionCount_check"
  CHECK ("randomQuestionCount" >= 0 AND ("randomQuestionCount" = 0 OR "moduleId" IS NOT NULL));

-- A test can be switched on as soon as it has a question. A module test also counts as having
-- questions when one of its practices draws from the pool and the pool is not empty: questions of
-- the module's published lessons whose test is on.
CREATE OR REPLACE FUNCTION enforce_test_complete() RETURNS trigger AS $$
BEGIN
  IF NEW."testEnabled" AND (TG_OP = 'INSERT' OR NOT OLD."testEnabled") AND NOT EXISTS (
    SELECT 1 FROM "Practice" p JOIN "Question" q ON q."practiceId" = p."id"
    WHERE CASE WHEN TG_TABLE_NAME = 'Lesson'
      THEN p."lessonId" = NEW."id" ELSE p."moduleId" = NEW."id" END
  ) AND NOT (
    TG_TABLE_NAME = 'Module'
    AND EXISTS (
      SELECT 1 FROM "Practice" p WHERE p."moduleId" = NEW."id" AND p."randomQuestionCount" > 0
    )
    AND EXISTS (
      SELECT 1 FROM "Question" q
      JOIN "Practice" lp ON lp."id" = q."practiceId"
      JOIN "Lesson" l ON l."id" = lp."lessonId"
      WHERE l."moduleId" = NEW."id" AND l."isPublished" AND l."testEnabled"
    )
  ) THEN
    RAISE EXCEPTION 'TEST_INCOMPLETE: test of % % has no questions', TG_TABLE_NAME, NEW."id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
