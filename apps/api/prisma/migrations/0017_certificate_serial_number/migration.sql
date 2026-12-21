-- A serial number (№0001) for every certificate, counted by the database.
-- Certificates issued before get theirs in the order of issue. The default fills the column, so
-- the previous version of the API keeps working after a rollback.
LOCK TABLE "Certificate" IN ACCESS EXCLUSIVE MODE;

ALTER TABLE "Certificate" ADD COLUMN "serialNumber" INTEGER;

UPDATE "Certificate" c
SET "serialNumber" = n."number"
FROM (
  SELECT "id", ROW_NUMBER() OVER (ORDER BY "issuedAt", "id") AS "number" FROM "Certificate"
) n
WHERE n."id" = c."id";

CREATE SEQUENCE "Certificate_serialNumber_seq" AS INTEGER OWNED BY "Certificate"."serialNumber";
SELECT setval(
  '"Certificate_serialNumber_seq"',
  (SELECT COALESCE(MAX("serialNumber"), 0) + 1 FROM "Certificate"),
  false
);

ALTER TABLE "Certificate"
  ALTER COLUMN "serialNumber" SET DEFAULT nextval('"Certificate_serialNumber_seq"'),
  ALTER COLUMN "serialNumber" SET NOT NULL;

CREATE UNIQUE INDEX "Certificate_serialNumber_key" ON "Certificate"("serialNumber");
