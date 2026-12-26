import type {
    Match,
    MatchEnding,
    MatchSet,
    MatchStats,
} from "@monsieurtis/hawkeye-interfaces/domain/match.entity";
import type {
    Entry,
    Round,
    Stage,
    Tournament,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";

export type NewMatch = Omit<
    Match,
    "id" | "tournamentId" | "pointSource" | "hasAllPoints"
> & {
    sets: MatchSet[];
    winnerStats: MatchStats | null;
    loserStats: MatchStats | null;
};

/** A tournament and all that happened in it. */
export type TournamentDraw = Omit<Tournament, "id"> & {
    stages: Omit<Stage, "tournamentId">[];
    entries: Omit<Entry, "tournamentId">[];
    matches: NewMatch[];
};

/** Just enough to find which match a source talks about. */
export interface MatchToFind {
    id: number;
    tournamentName: string;
    startsOn: string;
    round: Round;
    winnerName: string;
    loserName: string;
    ending: MatchEnding;
    sets: MatchSet[];
}

export interface TournamentRepository {
    /**
     * Saves a season. What it already had is updated and keeps its id, and what
     * the source no longer has goes away. A tournament that is the same as before
     * is not written again.
     */
    saveSeason: (season: number, draws: TournamentDraw[]) => Promise<void>;
    /** Matches of the main tour and of Challengers, not of the ITF. */
    findMatchesOfSeason: (season: number) => Promise<MatchToFind[]>;
}
