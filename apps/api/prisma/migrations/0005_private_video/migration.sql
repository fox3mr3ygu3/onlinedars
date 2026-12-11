-- Private lesson videos. Expand step: a nullable column, so a rollback needs no data change.
-- A VIDEO material has either an external `videoUrl` (YouTube / Vimeo / direct link) or an
-- uploaded file in private storage (`videoKey`), streamed only through GET /media/materials/:id
-- after an access check on every request.

-- AlterTable
ALTER TABLE "LessonMaterial" ADD COLUMN "videoKey" TEXT;

-- Keys follow the same shape the API validates (never a public `uploads/` key).
ALTER TABLE "LessonMaterial" ADD CONSTRAINT "LessonMaterial_videoKey_format_check"
  CHECK ("videoKey" IS NULL OR "videoKey" ~ '^videos/[0-9]{4}/[0-9]{2}/[a-z0-9]{16,64}\.(mp4|webm)$');
