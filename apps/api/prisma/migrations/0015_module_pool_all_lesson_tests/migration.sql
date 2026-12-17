-- The random-question pool of a module test is every question in the lesson tests of the
-- module's published lessons, whether the lesson test is switched on or not (admins may keep
-- lesson tests off and use them only as the module test's question bank). Only this module.
-- Only the trigger function changes, so rolling the code back is safe.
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
      WHERE l."moduleId" = NEW."id" AND l."isPublished"
    )
  ) THEN
    RAISE EXCEPTION 'TEST_INCOMPLETE: test of % % has no questions', TG_TABLE_NAME, NEW."id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
