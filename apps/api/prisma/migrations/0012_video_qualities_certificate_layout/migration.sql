-- Video qualities and certificate templates made from a PDF. Only adds a nullable column and a
-- new table, so rolling the code back is safe (the previous version ignores both).

-- AlterTable
ALTER TABLE "CertificateTemplate" ADD COLUMN "layout" JSONB;

-- CreateTable
CREATE TABLE "VideoAsset" (
    "videoKey" TEXT NOT NULL,
    "sourceQuality" INTEGER,
    "qualities" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoAsset_pkey" PRIMARY KEY ("videoKey")
);
