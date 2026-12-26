/** A line of the official ranking of a week. */
export interface RankingSnapshot {
    date: string;
    playerId: number;
    rank: number;
    points: number | null;
}
