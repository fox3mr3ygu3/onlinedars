-- Accounts an admin creates with only a login and password have no real name yet: the student
-- enters it in the cabinet. Expand-only: a nullable column; existing users count as complete
-- (the default fills them), so the previous release keeps working on this schema.
ALTER TABLE "User" ADD COLUMN "profileCompletedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
