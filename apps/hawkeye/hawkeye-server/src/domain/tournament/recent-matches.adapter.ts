import type { PlayerDirectory } from "@/domain/player/player-directory";

type Row = Record<string, string>;

const CATEGORIES: Record<string, string> = {
    "250": "ATP_250",
    "500": "ATP_500",
};

/** The ids of the archive have 4 digits, but for the Slams. */
export function toArchiveId(tournamentId: string, level: string): string {
    const match = /^(\d{4})-(\d{1,4})$/.exec(tournamentId);
    if (!match || level === "G") return tournamentId;
    return `${match[1]}-${match[2]!.padStart(4, "0")}`;
}

/**
 * Turns lines of TennisMyLife into lines of the archive: same columns, but
 * with the players of the ATP and the date of each match.
 */
export function toArchiveRows(
    rows: Row[],
    season: number,
    directory: PlayerDirectory,
): Row[] {
    const startOf = new Map<string, string>();
    for (const row of rows) {
        const start = startOf.get(row.tourney_id!);
        if (!start || row.tourney_date! < start) {
            startOf.set(row.tourney_id!, row.tourney_date!);
        }
    }
    const known = new Set<string>();
    return rows.flatMap((row) => {
        // A finished event may still be among those being played.
        const key = `${row.tourney_id} ${row.round} ${row.winner_id} ${row.loser_id}`;
        if (!row.tourney_id!.startsWith(`${season}-`) || known.has(key)) {
            return [];
        }
        known.add(key);
        const level = row.tourney_level!;
        const isChallenger = level === "C";
        return {
            ...row,
            tourney_id: toArchiveId(row.tourney_id!, level),
            tourney_name: isChallenger
                ? `${row.tourney_name!.replace(/ Challenger$/, "")} CH`
                : row.tourney_name!,
            tourney_level: CATEGORIES[level] ? "A" : level,
            category: CATEGORIES[level] ?? "",
            tourney_date: startOf.get(row.tourney_id!)!,
            winner_id: String(directory.byAtpId(row.winner_id!)),
            loser_id: String(directory.byAtpId(row.loser_id!)),
        };
    });
}

/**
 * Lines of the archive, completed with those of a more recent source: whole
 * tournaments, and those the archive has less of.
 */
export function mergeTournaments(archive: Row[], recent: Row[]): Row[] {
    const archived = Map.groupBy(archive, (row) => row.tourney_id!);
    const added = Map.groupBy(recent, (row) => row.tourney_id!);
    const merged = [...archive];
    for (const [id, rows] of added) {
        const mainDraw = (archived.get(id) ?? []).filter(
            (row) => !row.round!.startsWith("Q") || row.round === "QF",
        );
        if (mainDraw.length === 0) merged.push(...rows);
        else if (mainDraw.length < rows.length) {
            const kept = new Set(mainDraw.map(pairOf));
            merged.push(...rows.filter((row) => !kept.has(pairOf(row))));
        }
    }
    return merged;
}

const pairOf = (row: Row) => `${row.round} ${row.winner_id} ${row.loser_id}`;
