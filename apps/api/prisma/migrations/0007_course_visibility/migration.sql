-- Public / private courses. Expand step: a new column with a default, so existing courses stay
-- public and the previous app version keeps working after a rollback.
CREATE TYPE "CourseVisibility" AS ENUM ('PUBLIC', 'PRIVATE');
ALTER TABLE "Course" ADD COLUMN "visibility" "CourseVisibility" NOT NULL DEFAULT 'PUBLIC';
