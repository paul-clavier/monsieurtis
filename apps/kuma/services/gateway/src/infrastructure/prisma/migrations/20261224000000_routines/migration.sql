-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Routine" (
    "server" TEXT NOT NULL,
    "id" UUID NOT NULL,
    "secret" TEXT NOT NULL,
    "cron" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL,
    "nextRunAt" TIMESTAMPTZ(3) NOT NULL,
    "misses" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Routine_pkey" PRIMARY KEY ("server","id")
);

-- CreateIndex
CREATE INDEX "Routine_nextRunAt_idx" ON "Routine"("nextRunAt");

