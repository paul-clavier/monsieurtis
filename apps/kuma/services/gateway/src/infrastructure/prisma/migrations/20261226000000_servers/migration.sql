-- CreateTable
CREATE TABLE "Server" (
    "name" TEXT NOT NULL,
    "userId" TEXT,

    CONSTRAINT "Server_pkey" PRIMARY KEY ("name")
);

-- Those that have routines already. Their user links them by signing in.
INSERT INTO "Server" ("name") SELECT DISTINCT "server" FROM "Routine";

-- AddForeignKey
ALTER TABLE "Routine" ADD CONSTRAINT "Routine_server_fkey" FOREIGN KEY ("server") REFERENCES "Server"("name") ON DELETE CASCADE ON UPDATE CASCADE;
