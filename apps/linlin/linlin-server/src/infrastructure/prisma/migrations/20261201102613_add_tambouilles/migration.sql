-- CreateTable
CREATE TABLE "Tambouille" (
    "id" UUID NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tambouille_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TambouilleSetup" (
    "tambouilleId" UUID NOT NULL,
    "setupId" UUID NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "TambouilleSetup_pkey" PRIMARY KEY ("tambouilleId","setupId")
);

-- CreateIndex
CREATE INDEX "Tambouille_ownerId_date_idx" ON "Tambouille"("ownerId", "date");

-- CreateIndex
CREATE INDEX "TambouilleSetup_setupId_idx" ON "TambouilleSetup"("setupId");

-- AddForeignKey
ALTER TABLE "TambouilleSetup" ADD CONSTRAINT "TambouilleSetup_tambouilleId_fkey" FOREIGN KEY ("tambouilleId") REFERENCES "Tambouille"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TambouilleSetup" ADD CONSTRAINT "TambouilleSetup_setupId_fkey" FOREIGN KEY ("setupId") REFERENCES "Setup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
