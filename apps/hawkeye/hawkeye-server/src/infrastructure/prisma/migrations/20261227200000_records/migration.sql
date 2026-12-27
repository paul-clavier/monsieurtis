-- What the pipeline works out once a day, as it reads every match and point.

CREATE TABLE "player_career" (
    "player_id" INTEGER NOT NULL,
    "wins" SMALLINT NOT NULL,
    "losses" SMALLINT NOT NULL,
    "titles" SMALLINT NOT NULL,
    "slam_titles" SMALLINT NOT NULL,
    "best_rank" SMALLINT,
    "weeks_at_no_1" SMALLINT NOT NULL,
    "first_season" SMALLINT,
    "last_season" SMALLINT,

    CONSTRAINT "player_career_pkey" PRIMARY KEY ("player_id")
);

CREATE TABLE "record_holder" (
    "record_id" TEXT NOT NULL,
    "no" SMALLINT NOT NULL,
    "rank" SMALLINT NOT NULL,
    "player_id" INTEGER NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "opponent_id" INTEGER,
    "tournament_id" INTEGER,
    "detail" TEXT,
    "from_date" DATE,
    "to_date" DATE,
    "is_ongoing" BOOLEAN NOT NULL,

    CONSTRAINT "record_holder_pkey" PRIMARY KEY ("record_id","no")
);

ALTER TABLE "player_career" ADD CONSTRAINT "player_career_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "record_holder" ADD CONSTRAINT "record_holder_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "record_holder" ADD CONSTRAINT "record_holder_opponent_id_fkey" FOREIGN KEY ("opponent_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "record_holder" ADD CONSTRAINT "record_holder_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournament"("id") ON DELETE CASCADE ON UPDATE CASCADE;
