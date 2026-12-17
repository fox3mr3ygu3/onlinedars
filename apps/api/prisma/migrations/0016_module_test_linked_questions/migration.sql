-- "Auto-create test": a module test holds lesson-test questions picked at random once, the same
-- for every student. They are linked, not copied. Replaces the per-student random draw.
CREATE TABLE "PracticeQuestionLink" (
  "practiceId" TEXT NOT NULL,
  "questionId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PracticeQuestionLink_pkey" PRIMARY KEY ("practiceId", "questionId")
);
CREATE INDEX "PracticeQuestionLink_questionId_idx" ON "PracticeQuestionLink"("questionId");
ALTER TABLE "PracticeQuestionLink" ADD CONSTRAINT "PracticeQuestionLink_practiceId_fkey"
  FOREIGN KEY ("practiceId") REFERENCES "Practice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PracticeQuestionLink" ADD CONSTRAINT "PracticeQuestionLink_questionId_fkey"
  FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every practice that drew random questions per student gets that many fixed ones now, picked
-- at random from the same pool (published lessons of its module whose test is on), never more
-- than fit in one practice (200). `randomQuestionCount` stays as it was, so a rollback to the
-- previous version still finds it; this version no longer reads it.
INSERT INTO "PracticeQuestionLink" ("practiceId", "questionId", "position")
SELECT pick."practiceId", pick."questionId", pick.n
FROM (
  SELECT p."id" AS "practiceId", q."id" AS "questionId",
         ROW_NUMBER() OVER (PARTITION BY p."id" ORDER BY random()) AS n,
         LEAST(p."randomQuestionCount",
               200 - (SELECT COUNT(*) FROM "Question" oq WHERE oq."practiceId" = p."id")) AS cap
  FROM "Practice" p
  JOIN "Lesson" l ON l."moduleId" = p."moduleId" AND l."isPublished" AND l."testEnabled"
  JOIN "Practice" lp ON lp."lessonId" = l."id"
  JOIN "Question" q ON q."practiceId" = lp."id"
  WHERE p."moduleId" IS NOT NULL AND p."randomQuestionCount" > 0
) pick
WHERE pick.n <= pick.cap;

-- A test can be switched on as soon as it has a question. A module test also counts linked
-- questions of published lessons. The old draw condition stays so the previous version keeps
-- working after a rollback.
CREATE OR REPLACE FUNCTION enforce_test_complete() RETURNS trigger AS $$
BEGIN
  IF NEW."testEnabled" AND (TG_OP = 'INSERT' OR NOT OLD."testEnabled") AND NOT EXISTS (
    SELECT 1 FROM "Practice" p JOIN "Question" q ON q."practiceId" = p."id"
    WHERE CASE WHEN TG_TABLE_NAME = 'Lesson'
      THEN p."lessonId" = NEW."id" ELSE p."moduleId" = NEW."id" END
  ) AND NOT (
    TG_TABLE_NAME = 'Module' AND EXISTS (
      SELECT 1 FROM "Practice" p
      JOIN "PracticeQuestionLink" k ON k."practiceId" = p."id"
      JOIN "Question" q ON q."id" = k."questionId"
      JOIN "Practice" lp ON lp."id" = q."practiceId"
      JOIN "Lesson" l ON l."id" = lp."lessonId"
      WHERE p."moduleId" = NEW."id" AND l."isPublished"
    )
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
