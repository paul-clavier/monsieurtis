import type { PlayerDirectory } from "@/domain/player/player-directory";

type Row = Record<string, string>;

/** The part we read of a scoreboard of ESPN. */
export interface Scoreboard {
    events?: ScoreboardEvent[];
}

export interface ScoreboardEvent {
    id: string;
    name: string;
    groupings?: {
        grouping: { slug: string };
        competitions: ScoreboardMatch[];
    }[];
}

export interface ScoreboardMatch {
    id: string;
    round: { displayName: string };
    status: { type: { name: string } };
    format?: { regulation?: { periods?: number } };
    competitors: ScoreboardPlayer[];
}

interface ScoreboardPlayer {
    id: string;
    winner?: boolean;
    athlete?: { displayName?: string };
    linescores?: { value: number; tiebreak?: number }[];
}

const ENDINGS: Record<string, string> = {
    STATUS_FINAL: "",
    STATUS_RETIRED: "RET",
    STATUS_WALKOVER: "W/O",
};

/** Below this, a few same matches may be those of another event. */
const LEAST_SHARED_MATCHES = 3;

/** Men's singles of each event, once: an event is in several months. */
export function eventsOf(
    scoreboards: Scoreboard[],
): Map<string, ScoreboardMatch[]> {
    const events = new Map<string, ScoreboardMatch[]>();
    for (const { events: all = [] } of scoreboards) {
        for (const event of all) {
            const singles = event.groupings?.find(
                ({ grouping }) => grouping.slug === "mens-singles",
            );
            if (singles) events.set(event.id, singles.competitions);
        }
    }
    return events;
}

/**
 * The qualifying of ESPN, as lines of the archive, for the tournaments that
 * lack it. Events have no id in common: the matches of the main draw tell which
 * tournament it is.
 */
export function toQualifyingRows(
    scoreboards: Scoreboard[],
    rows: Row[],
    directory: PlayerDirectory,
): { rows: Row[]; unknownPlayers: string[] } {
    const tournaments = Map.groupBy(
        rows.filter((row) => !["C", "D"].includes(row.tourney_level!)),
        (row) => row.tourney_id!,
    );
    const tournamentsOf = new Map<string, Set<string>>();
    for (const [id, all] of tournaments) {
        for (const row of all) {
            const pair = `${row.winner_id} ${row.loser_id}`;
            const ids = tournamentsOf.get(pair);
            if (ids) ids.add(id);
            else tournamentsOf.set(pair, new Set([id]));
        }
    }

    const unknownPlayers = new Set<string>();
    const found: Row[] = [];
    for (const matches of eventsOf(scoreboards).values()) {
        const shared = new Map<string, number>();
        const qualifying: Row[] = [];
        const hasThreeRounds = matches.some(
            ({ round }) => round.displayName === "Qualifying 2nd Round",
        );
        for (const match of matches) {
            const winner = match.competitors.find((player) => player.winner);
            const loser = match.competitors.find((player) => !player.winner);
            const ending = ENDINGS[match.status.type.name];
            if (!winner || !loser || ending === undefined) continue;
            const round = roundOf(match.round.displayName, hasThreeRounds);
            const [winnerId, loserId] = [winner, loser].map((player) => {
                const name = player.athlete?.displayName ?? "";
                const id = directory.byRecentName(name);
                if (id === null && round) unknownPlayers.add(name);
                return id;
            });
            if (!winnerId || !loserId) continue;
            if (!round) {
                const pair = `${winnerId} ${loserId}`;
                for (const id of tournamentsOf.get(pair) ?? []) {
                    shared.set(id, (shared.get(id) ?? 0) + 1);
                }
                continue;
            }
            qualifying.push({
                round,
                winner_id: String(winnerId),
                loser_id: String(loserId),
                winner_entry: "",
                loser_entry: "",
                score: scoreOf(winner, loser, ending),
                best_of: "3",
            });
        }
        const [best] = [...shared].sort((a, b) => b[1] - a[1]);
        if (!best || best[1] < LEAST_SHARED_MATCHES) continue;
        const own = tournaments.get(best[0])!;
        if (own.some((row) => /^Q\d$/.test(row.round!))) continue;
        const { tourney_id, tourney_name, tourney_level } = own[0]!;
        const { category, tourney_date, draw_size, surface } = own[0]!;
        found.push(
            ...qualifying.map((row) => ({
                ...row,
                tourney_id: tourney_id!,
                tourney_name: tourney_name!,
                tourney_level: tourney_level!,
                tourney_date: tourney_date!,
                draw_size: draw_size!,
                surface: surface!,
                category: category ?? "",
            })),
        );
    }
    return { rows: found, unknownPlayers: [...unknownPlayers] };
}

/** Null for the main draw. */
function roundOf(name: string, hasThreeRounds: boolean): string | null {
    if (name === "Qualifying 1st Round") return "Q1";
    if (name === "Qualifying 2nd Round") return "Q2";
    if (name === "Qualifying Final") return hasThreeRounds ? "Q3" : "Q2";
    return null;
}

/** "6-4 6-7(5) 3-0 RET", from the side of the winner. */
function scoreOf(
    winner: ScoreboardPlayer,
    loser: ScoreboardPlayer,
    ending: string,
): string {
    if (ending === "W/O") return ending;
    const lost = loser.linescores ?? [];
    const sets = (winner.linescores ?? []).map((set, i) => {
        const other = lost[i];
        const tieBreak =
            set.tiebreak !== undefined && other?.tiebreak !== undefined
                ? `(${Math.min(set.tiebreak, other.tiebreak)})`
                : "";
        return `${set.value}-${other?.value ?? 0}${tieBreak}`;
    });
    return [...sets, ending].filter(Boolean).join(" ");
}

/** The names of players by their ESPN id, that rankings don't give. */
export function playerNamesOf(scoreboards: Scoreboard[]): Map<string, string> {
    const names = new Map<string, string>();
    for (const matches of eventsOf(scoreboards).values()) {
        for (const { id, athlete } of matches.flatMap((m) => m.competitors)) {
            if (athlete?.displayName) names.set(id, athlete.displayName);
        }
    }
    return names;
}
