-- Deleting a course keeps its issued certificates (they carry the name, course title and date).
-- Before, the foreign key blocked the delete. Additive for the previous version of the API: it only
-- meets a NULL "courseId" after a course with certificates was deleted.
ALTER TABLE "Certificate"
  ADD COLUMN "trainingStartedAt" TIMESTAMP(3),
  ADD COLUMN "courseHours" TEXT,
  ALTER COLUMN "courseId" DROP NOT NULL;

ALTER TABLE "Certificate" DROP CONSTRAINT "Certificate_courseId_fkey";
ALTER TABLE "Certificate" ADD CONSTRAINT "Certificate_courseId_fkey"
  FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
