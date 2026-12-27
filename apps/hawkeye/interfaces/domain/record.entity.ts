import type { RankedPlayer } from "./ranking.entity";
import type { TournamentCategory } from "./tournament.entity";

/** What a record is about, to find it by. */
export const RECORD_TAGS = [
    "Titles",
    "Matches",
    "Sets",
    "Games",
    "Points",
    "Serve",
    "Aces",
    "Ranking",
    "Age",
    "Streak",
    "Season",
    "One match",
    "Clay",
    "Grass",
    "Hard",
    "Grand Slam",
    "Masters 1000",
] as const;
export type RecordTag = (typeof RECORD_TAGS)[number];

export type RecordUnit =
    | "count"
    | "percent"
    | "minutes"
    | "km/h"
    /** An age. */
    | "days";

export interface TennisRecord {
    id: string;
    title: string;
    /** What the number leaves out, or what it takes to be on the list. */
    note: string | null;
    tags: RecordTag[];
    unit: RecordUnit;
}

export interface RecordHolder {
    /** The same for equals. */
    rank: number;
    player: RankedPlayer;
    value: number;
    opponent: RankedPlayer | null;
    tournament: {
        name: string;
        season: number;
        category: TournamentCategory;
    } | null;
    /** A season, or the name of an event. */
    detail: string | null;
    from: string | null;
    to: string | null;
    /** A streak that can still get longer. */
    isOngoing: boolean;
}

export type TennisRecordWithHolders = TennisRecord & {
    /** Best first. */
    holders: RecordHolder[];
};
