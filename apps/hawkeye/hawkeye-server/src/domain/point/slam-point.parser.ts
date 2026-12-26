import { toInt } from "@/utils/csv";
import type { PointOutcome } from "@monsieurtis/hawkeye-interfaces/domain/match.entity";
import type { SourcePoint } from "./point.entity";

const KMH_PER_MILE = 1.609344;

/** Reads a line of the Slam files. Null: not a point (warm-up, end of a set). */
export function parseSlamPoint(
    row: Record<string, string>,
): SourcePoint | null {
    const winner = row.PointWinner;
    const server = row.PointServer;
    if (winner !== "1" && winner !== "2") return null;
    if (server !== "1" && server !== "2") return null;
    const setNo = toInt(row.SetNo);
    const gameNo = toInt(row.GameNo);
    if (!setNo || !gameNo) return null;

    const kmh = toInt(row.Speed_KMH) || null;
    const mph = toInt(row.Speed_MPH) || null;
    const speed = kmh ?? (mph ? Math.round(mph * KMH_PER_MILE) : null);
    const serveNo = toInt(row.ServeNumber) || toInt(row.ServeIndicator);
    return {
        setNo,
        sourceGameNo: gameNo,
        isServedByFirst: server === "1",
        isWonByFirst: winner === "1",
        outcome: outcomeOf(row, winner),
        serveNo: serveNo === 1 || serveNo === 2 ? serveNo : null,
        // Out of the range of a serve: a radar error.
        serveKmh: speed && speed >= 60 && speed <= 270 ? speed : null,
        rallyLength: toInt(row.RallyCount) || toInt(row.Rally) || null,
    };
}

function outcomeOf(row: Record<string, string>, winner: "1" | "2") {
    const loser = winner === "1" ? "2" : "1";
    const has = (player: string, column: string) =>
        row[`P${player}${column}`] === "1";
    let outcome: PointOutcome = "UNKNOWN";
    if (has(winner, "Ace")) outcome = "ACE";
    else if (has(loser, "DoubleFault")) outcome = "DOUBLE_FAULT";
    else if (has(winner, "Winner")) outcome = "WINNER";
    else if (has(loser, "UnfErr")) outcome = "UNFORCED_ERROR";
    else if (has(loser, "ForcedError")) outcome = "FORCED_ERROR";
    return outcome;
}
