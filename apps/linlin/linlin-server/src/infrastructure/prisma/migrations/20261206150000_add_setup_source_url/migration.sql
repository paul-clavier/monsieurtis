-- Where a setup's recipe comes from, e.g. the julescooking.com page it was
-- imported from. Optional: most setups are written by hand.

-- AlterTable
ALTER TABLE "Setup" ADD COLUMN "sourceUrl" TEXT;
