-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "tournament_category" AS ENUM ('GRAND_SLAM', 'MASTERS_1000', 'ATP_500', 'ATP_250', 'ATP_FINALS', 'NEXT_GEN_FINALS', 'TEAM_EVENT', 'DAVIS_CUP', 'OLYMPICS', 'CHALLENGER', 'ITF');

-- CreateEnum
CREATE TYPE "surface" AS ENUM ('HARD', 'CLAY', 'GRASS', 'CARPET');

-- CreateEnum
CREATE TYPE "round" AS ENUM ('Q1', 'Q2', 'Q3', 'Q4', 'R128', 'R64', 'R32', 'RR', 'R16', 'QF', 'SF', 'BR', 'F', 'W');

-- CreateEnum
CREATE TYPE "match_ending" AS ENUM ('COMPLETED', 'RETIRED', 'WALKOVER', 'DEFAULTED', 'ABANDONED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "point_source" AS ENUM ('MATCH_CHARTING', 'SLAM_POINT_BY_POINT');

-- CreateEnum
CREATE TYPE "point_outcome" AS ENUM ('ACE', 'UNRETURNED_SERVE', 'DOUBLE_FAULT', 'WINNER', 'FORCED_ERROR', 'UNFORCED_ERROR', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "import_status" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "season" (
    "year" SMALLINT NOT NULL,

    CONSTRAINT "season_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "tournament" (
    "id" SERIAL NOT NULL,
    "source_id" TEXT NOT NULL,
    "season_year" SMALLINT NOT NULL,
    "name" TEXT NOT NULL,
    "label" TEXT,
    "sponsor_name" TEXT,
    "city" TEXT,
    "category" "tournament_category" NOT NULL,
    "points_class" TEXT,
    "surface" "surface",
    "draw_size" SMALLINT,
    "starts_on" DATE NOT NULL,
    "is_name_reviewed" BOOLEAN NOT NULL,

    CONSTRAINT "tournament_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stage" (
    "tournament_id" INTEGER NOT NULL,
    "round" "round" NOT NULL,
    "points" SMALLINT,

    CONSTRAINT "stage_pkey" PRIMARY KEY ("tournament_id","round")
);

-- CreateTable
CREATE TABLE "player" (
    "id" INTEGER NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "hand" CHAR(1),
    "born_on" DATE,
    "country" CHAR(3),
    "height_cm" SMALLINT,

    CONSTRAINT "player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entry" (
    "tournament_id" INTEGER NOT NULL,
    "player_id" INTEGER NOT NULL,
    "seed" SMALLINT,
    "entry_type" TEXT,
    "reached" "round" NOT NULL,
    "points" SMALLINT,

    CONSTRAINT "entry_pkey" PRIMARY KEY ("tournament_id","player_id")
);

-- CreateTable
CREATE TABLE "match" (
    "id" SERIAL NOT NULL,
    "tournament_id" INTEGER NOT NULL,
    "round" "round" NOT NULL,
    "no" INTEGER,
    "winner_id" INTEGER NOT NULL,
    "loser_id" INTEGER NOT NULL,
    "winner_rank" SMALLINT,
    "loser_rank" SMALLINT,
    "score" TEXT,
    "ending" "match_ending" NOT NULL,
    "best_of" SMALLINT,
    "minutes" SMALLINT,
    "point_source" "point_source",
    "has_all_points" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "match_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_stats" (
    "match_id" INTEGER NOT NULL,
    "is_winner" BOOLEAN NOT NULL,
    "aces" SMALLINT,
    "double_faults" SMALLINT,
    "serve_points" SMALLINT,
    "first_serves_in" SMALLINT,
    "first_serves_won" SMALLINT,
    "second_serves_won" SMALLINT,
    "service_games" SMALLINT,
    "break_points_saved" SMALLINT,
    "break_points_faced" SMALLINT,

    CONSTRAINT "match_stats_pkey" PRIMARY KEY ("match_id","is_winner")
);

-- CreateTable
CREATE TABLE "match_set" (
    "match_id" INTEGER NOT NULL,
    "no" SMALLINT NOT NULL,
    "winner_games" SMALLINT NOT NULL,
    "loser_games" SMALLINT NOT NULL,
    "tie_break_loser_points" SMALLINT,

    CONSTRAINT "match_set_pkey" PRIMARY KEY ("match_id","no")
);

-- CreateTable
CREATE TABLE "game" (
    "match_id" INTEGER NOT NULL,
    "set_no" SMALLINT NOT NULL,
    "no" SMALLINT NOT NULL,
    "is_tie_break" BOOLEAN NOT NULL,
    "served_by_winner" BOOLEAN NOT NULL,
    "won_by_winner" BOOLEAN NOT NULL,

    CONSTRAINT "game_pkey" PRIMARY KEY ("match_id","set_no","no")
);

-- CreateTable
CREATE TABLE "point" (
    "match_id" INTEGER NOT NULL,
    "no" SMALLINT NOT NULL,
    "set_no" SMALLINT NOT NULL,
    "game_no" SMALLINT NOT NULL,
    "served_by_winner" BOOLEAN NOT NULL,
    "won_by_winner" BOOLEAN NOT NULL,
    "outcome" "point_outcome" NOT NULL,
    "serve_no" SMALLINT,
    "serve_kmh" SMALLINT,
    "rally_length" SMALLINT,

    CONSTRAINT "point_pkey" PRIMARY KEY ("match_id","no")
);

-- CreateTable
CREATE TABLE "ranking_snapshot" (
    "date" DATE NOT NULL,
    "player_id" INTEGER NOT NULL,
    "rank" SMALLINT NOT NULL,
    "points" INTEGER,

    CONSTRAINT "ranking_snapshot_pkey" PRIMARY KEY ("date","player_id")
);

-- CreateTable
CREATE TABLE "import_run" (
    "id" SERIAL NOT NULL,
    "step" TEXT NOT NULL,
    "seasons" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "status" "import_status" NOT NULL,
    "rows_read" INTEGER NOT NULL DEFAULT 0,
    "rows_loaded" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "import_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "import_issue" (
    "id" SERIAL NOT NULL,
    "run_id" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "detail" TEXT,

    CONSTRAINT "import_issue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tournament_source_id_key" ON "tournament"("source_id");

-- CreateIndex
CREATE INDEX "tournament_name_idx" ON "tournament"("name");

-- CreateIndex
CREATE INDEX "tournament_starts_on_idx" ON "tournament"("starts_on");

-- CreateIndex
CREATE INDEX "player_last_name_idx" ON "player"("last_name");

-- CreateIndex
CREATE INDEX "entry_player_id_idx" ON "entry"("player_id");

-- CreateIndex
CREATE INDEX "match_winner_id_idx" ON "match"("winner_id");

-- CreateIndex
CREATE INDEX "match_loser_id_idx" ON "match"("loser_id");

-- CreateIndex
CREATE UNIQUE INDEX "match_tournament_id_round_winner_id_loser_id_key" ON "match"("tournament_id", "round", "winner_id", "loser_id");

-- CreateIndex
CREATE INDEX "ranking_snapshot_player_id_date_idx" ON "ranking_snapshot"("player_id", "date");

-- CreateIndex
CREATE INDEX "import_issue_run_id_kind_idx" ON "import_issue"("run_id", "kind");

-- AddForeignKey
ALTER TABLE "tournament" ADD CONSTRAINT "tournament_season_year_fkey" FOREIGN KEY ("season_year") REFERENCES "season"("year") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stage" ADD CONSTRAINT "stage_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entry" ADD CONSTRAINT "entry_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entry" ADD CONSTRAINT "entry_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_winner_id_fkey" FOREIGN KEY ("winner_id") REFERENCES "player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match" ADD CONSTRAINT "match_loser_id_fkey" FOREIGN KEY ("loser_id") REFERENCES "player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_stats" ADD CONSTRAINT "match_stats_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_set" ADD CONSTRAINT "match_set_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game" ADD CONSTRAINT "game_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "point" ADD CONSTRAINT "point_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ranking_snapshot" ADD CONSTRAINT "ranking_snapshot_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_issue" ADD CONSTRAINT "import_issue_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "import_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

