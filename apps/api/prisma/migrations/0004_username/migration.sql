-- Admin-chosen sign-in name ("login"). Expand step: the column is nullable, so existing accounts
-- keep signing in with their email or phone and a rollback needs no data change.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "username" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- Every account still needs some way to sign in: a login, an email or a phone.
ALTER TABLE "User" DROP CONSTRAINT "User_email_or_phone_check";
ALTER TABLE "User" ADD CONSTRAINT "User_login_check"
  CHECK ("username" IS NOT NULL OR "email" IS NOT NULL OR "phone" IS NOT NULL);

-- Logins are stored lower-cased and follow the same shape the API validates.
ALTER TABLE "User" ADD CONSTRAINT "User_username_format_check"
  CHECK ("username" IS NULL OR "username" ~ '^[a-z][a-z0-9._-]{2,31}$');
