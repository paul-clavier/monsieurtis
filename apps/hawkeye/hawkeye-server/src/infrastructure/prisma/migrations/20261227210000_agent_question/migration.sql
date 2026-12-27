-- CreateTable
CREATE TABLE "agent_question" (
    "id" SERIAL NOT NULL,
    "visitor" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "asked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "queries" SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT "agent_question_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "agent_question_token_hash_key" ON "agent_question"("token_hash");

-- CreateIndex
CREATE INDEX "agent_question_asked_at_idx" ON "agent_question"("asked_at");
