-- The final exam can also draw from the lesson-test questions of the course (used where they
-- are, never copied). Off for every existing exam.
ALTER TABLE "Exam" ADD COLUMN "includeLessonQuestions" BOOLEAN NOT NULL DEFAULT false;

-- "Pick at random" and "shuffle the order" become two settings. Until now `shuffleQuestions`
-- did both, so existing exams keep their behaviour: randomPick starts equal to it.
ALTER TABLE "Exam" ADD COLUMN "randomPick" BOOLEAN NOT NULL DEFAULT true;
UPDATE "Exam" SET "randomPick" = "shuffleQuestions";
