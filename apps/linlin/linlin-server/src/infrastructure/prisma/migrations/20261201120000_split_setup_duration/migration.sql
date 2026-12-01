-- Two durations per setup instead of one `time`: the existing value becomes
-- the cooking (hands-on) duration, and the heating duration starts at 0.

-- AlterTable
ALTER TABLE "Setup" RENAME COLUMN "time" TO "cookingDuration";

-- AlterTable
ALTER TABLE "Setup" ADD COLUMN     "heatingDuration" INTEGER NOT NULL DEFAULT 0;
