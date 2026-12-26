import type { MatchPoints } from "./point.entity";

export interface PointRepository {
    /**
     * Saves the points of a season, where they changed. Its other matches lose
     * those they had.
     */
    saveSeason: (season: number, matches: MatchPoints[]) => Promise<void>;
}
