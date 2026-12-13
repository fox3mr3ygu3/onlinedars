-- Language a course is taught in. Expand step: a new column with a default, so existing courses
-- become Uzbek and the previous app version keeps working after a rollback.
CREATE TYPE "CourseLanguage" AS ENUM ('UZ', 'RU', 'EN');
ALTER TABLE "Course" ADD COLUMN "language" "CourseLanguage" NOT NULL DEFAULT 'UZ';
