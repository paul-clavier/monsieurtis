-- AlterTable
ALTER TABLE "tournament" ADD COLUMN "checksum" TEXT;

-- AlterTable
ALTER TABLE "match" ADD COLUMN "point_checksum" TEXT;
