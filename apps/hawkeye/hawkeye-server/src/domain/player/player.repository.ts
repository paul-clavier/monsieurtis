import type { Player } from "@monsieurtis/hawkeye-interfaces/domain/player.entity";

export type RankedPlayer = Player & { weeksRanked: number };

export interface PlayerRepository {
    /** Adds the players, or updates those already there. */
    saveMany: (players: Player[]) => Promise<void>;
    findById: (id: number) => Promise<Player | null>;
    findIds: () => Promise<Set<number>>;
    /** With how many weeks each was ranked: tells the real one of two copies. */
    findAll: () => Promise<RankedPlayer[]>;
}
