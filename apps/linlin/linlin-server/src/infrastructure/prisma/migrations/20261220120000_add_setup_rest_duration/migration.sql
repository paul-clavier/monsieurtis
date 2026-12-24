-- A third, optional duration per setup: waiting time (resting, chilling,
-- rising…), in minutes. Existing setups have none.

-- AlterTable
ALTER TABLE "Setup" ADD COLUMN     "restDuration" INTEGER NOT NULL DEFAULT 0;
