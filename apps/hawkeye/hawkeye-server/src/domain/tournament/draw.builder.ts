import type { ImportIssue } from "@/domain/import-run/import-run.repository";
import { parseScore } from "@/domain/match/score.parser";
import {
    type PlayedMatch,
    type PointsContext,
    pointsOf,
} from "@/domain/ranking/points.rules";
import { toInt } from "@/utils/csv";
import { parseCompactDate } from "@/utils/date";
import type { MatchStats } from "@monsieurtis/hawkeye-interfaces/domain/match.entity";
import {
    type Round,
    ROUNDS,
    type Surface,
    type TournamentCategory,
} from "@monsieurtis/hawkeye-interfaces/domain/tournament.entity";
import type { TournamentCatalog, TournamentFacts } from "./tournament-catalog";
import type { NewMatch, TournamentDraw } from "./tournament.repository";

type Row = Record<string, string>;

const order = (round: Round) => ROUNDS.indexOf(round);
const isQualifying = (round: Round) => /^Q[1-4]$/.test(round);
/** Levels of the main tour: an unknown name there needs a look. */
const MAIN_TOUR = new Set(["G", "M", "A", "F", "O"]);

/** In 2007, some events had a play-in round before their groups. */
const ROUND_ALIASES: Record<string, Round> = { ER: "R32" };

const SURFACES: Record<string, Surface> = {
    Hard: "HARD",
    Clay: "CLAY",
    Grass: "GRASS",
    Carpet: "CARPET",
};

/** Builds the draws of a season from the match files of the archive. */
export function buildDraws(
    season: number,
    rows: Row[],
    catalog: TournamentCatalog,
    isKnownPlayer: (id: number) => boolean,
): { draws: TournamentDraw[]; issues: ImportIssue[] } {
    const issues: ImportIssue[] = [];
    const rowsOf = new Map<string, Row[]>();
    for (const row of rows) {
        // The three files share the ids of a tournament, but a few ids are
        // those of both an ATP event and a Challenger.
        const isLower = row.tourney_level === "C" || isItf(row.tourney_level!);
        const key = `${row.tourney_id}${isLower ? `|${row.tourney_name}` : ""}`;
        const group = rowsOf.get(key);
        if (group) group.push(row);
        else rowsOf.set(key, [row]);
    }

    const draws: TournamentDraw[] = [];
    const usedIds = new Set<string>();
    for (const group of rowsOf.values()) {
        const first = group[0]!;
        let sourceId = first.tourney_id!;
        if (usedIds.has(sourceId)) {
            sourceId = `${sourceId}-${first.tourney_name}`;
            issues.push({ kind: "shared-tournament-id", key: sourceId });
        }
        usedIds.add(sourceId);
        const draw = buildDraw(
            season,
            sourceId,
            group,
            catalog,
            isKnownPlayer,
            issues,
        );
        if (draw) draws.push(draw);
    }
    return { draws, issues };
}

/** Columns added to the archive's by the adapters of the other sources. */
const factsOf = (row: Row): TournamentFacts => ({
    category: (row.category || null) as TournamentCategory | null,
    pointsClass: row.points_class,
    sponsorName: row.sponsor_name,
    city: row.city,
});

const isItf = (level: string) => /^(S|\d+)$/.test(level);

function buildDraw(
    season: number,
    sourceId: string,
    rows: Row[],
    catalog: TournamentCatalog,
    isKnownPlayer: (id: number) => boolean,
    issues: ImportIssue[],
): TournamentDraw | null {
    const first = rows[0]!;
    const name = first.tourney_name!;
    const level = first.tourney_level!;
    const identity = catalog.identify(
        first.tourney_id!,
        name,
        level,
        factsOf(first),
    );
    const startsOn = parseCompactDate(first.tourney_date);
    if (!identity || !startsOn) {
        const kind = identity ? "bad-date" : "unknown-category";
        issues.push({ kind, key: sourceId, detail: name });
        return null;
    }
    if (!identity.isNameReviewed && MAIN_TOUR.has(level)) {
        issues.push({ kind: "unreviewed-name", key: sourceId, detail: name });
    }

    if (identity.category === "CHALLENGER" && !identity.pointsClass) {
        issues.push({ kind: "unknown-points", key: sourceId, detail: name });
    }

    const matches = new Map<string, NewMatch>();
    const entryRows = new Map<number, { seed: number | null; type: string }>();
    for (const row of rows) {
        const winnerId = Number(row.winner_id);
        const loserId = Number(row.loser_id);
        const round = ROUND_ALIASES[row.round!] ?? (row.round as Round);
        const key = `${sourceId} ${round} ${winnerId} ${loserId}`;
        if (!ROUNDS.includes(round)) {
            issues.push({ kind: "unknown-round", key });
            continue;
        }
        if (!isKnownPlayer(winnerId) || !isKnownPlayer(loserId)) {
            issues.push({ kind: "unknown-player", key });
            continue;
        }
        if (matches.has(key)) {
            issues.push({ kind: "duplicate-match", key });
            continue;
        }
        const { sets, ending } = parseScore(row.score!);
        if (ending === "UNKNOWN") {
            issues.push({ kind: "unread-score", key, detail: row.score });
        }
        matches.set(key, {
            round,
            no: toInt(row.match_num),
            winnerId,
            loserId,
            winnerRank: toInt(row.winner_rank),
            loserRank: toInt(row.loser_rank),
            score: row.score!.trim() || null,
            ending,
            bestOf: toInt(row.best_of),
            minutes: toInt(row.minutes) || null,
            sets,
            winnerStats: readStats(row, "w"),
            loserStats: readStats(row, "l"),
        });
        for (const side of ["winner", "loser"] as const) {
            const id = Number(row[`${side}_id`]);
            // Seeds and wild cards of qualifying aren't those of the draw.
            if (isQualifying(round) && entryRows.has(id)) continue;
            entryRows.set(id, {
                seed: toInt(row[`${side}_seed`]),
                type: row[`${side}_entry`]!.trim().toUpperCase(),
            });
        }
    }
    if (matches.size === 0) return null;

    const all = [...matches.values()].sort(
        (a, b) => order(a.round) - order(b.round),
    );
    const rounds = [...new Set(all.map((match) => match.round))];
    const lastQualifyingRound = rounds.findLast(isQualifying) ?? null;
    const firstRound = rounds.find((round) => !isQualifying(round)) ?? "R32";
    const context: PointsContext = {
        category: identity.category,
        pointsClass: identity.pointsClass,
        name: identity.name,
        season,
        firstRound,
        startsOn,
    };

    // Won match by match, the others have no round to reach.
    const isBeingPlayed = !rounds.includes("F") && !isPerWin(context);
    const played = new Map<number, PlayedMatch[]>();
    for (const match of all) {
        const { round, winnerId, loserId, winnerRank, loserRank } = match;
        add(played, winnerId, {
            round,
            hasWon: true,
            opponentRank: loserRank,
        });
        add(played, loserId, {
            round,
            hasWon: false,
            opponentRank: winnerRank,
        });
    }
    const entries = [...played].map(([playerId, playerMatches]) => {
        const { seed, type } = entryRows.get(playerId)!;
        const last = playerMatches.at(-1)!;
        const reached: Round =
            last.round === "F" && last.hasWon
                ? "W"
                : isBeingPlayed && last.hasWon
                  ? roundAfter(last.round)
                  : last.round;
        // The archive forgets to say it of some qualifiers.
        const hasQualified =
            playerMatches.some(
                ({ round, hasWon }) => round === lastQualifyingRound && hasWon,
            ) && !isQualifying(reached);
        const entryType = type || (hasQualified ? "Q" : null);
        return {
            playerId,
            seed,
            entryType,
            reached,
            points: pointsOf(
                context,
                { matches: playerMatches, reached, entryType },
                lastQualifyingRound,
            ),
        };
    });

    return {
        ...identity,
        sourceId,
        seasonYear: season,
        surface: SURFACES[first.surface!] ?? null,
        drawSize: toInt(first.draw_size),
        startsOn,
        stages: stagesOf(context, rounds, lastQualifyingRound),
        entries,
        matches: all,
    };
}

function stagesOf(
    context: PointsContext,
    rounds: Round[],
    lastQualifyingRound: Round | null,
) {
    const all: Round[] = rounds.includes("F") ? [...rounds, "W"] : rounds;
    return all.map((round) => {
        // A win before, so as not to be taken for a bye lost at once.
        const matches: PlayedMatch[] = [
            { round: context.firstRound, hasWon: true, opponentRank: null },
        ];
        const points = isPerWin(context)
            ? null
            : pointsOf(
                  context,
                  { matches, reached: round, entryType: null },
                  lastQualifyingRound,
              );
        return { round, points };
    });
}

const isPerWin = ({ category }: PointsContext) =>
    ["ATP_FINALS", "NEXT_GEN_FINALS", "TEAM_EVENT", "DAVIS_CUP"].includes(
        category,
    );

const KNOCKOUT: Round[] = ["R128", "R64", "R32", "R16", "QF", "SF", "F"];

/** Where a winner goes. Not for qualifying: they may still withdraw. */
function roundAfter(round: Round): Round {
    const index = KNOCKOUT.indexOf(round);
    return KNOCKOUT[index + 1] && index !== -1 ? KNOCKOUT[index + 1]! : round;
}

function add<Key, Value>(map: Map<Key, Value[]>, key: Key, value: Value) {
    const values = map.get(key);
    if (values) values.push(value);
    else map.set(key, [value]);
}

function readStats(row: Row, side: "w" | "l"): MatchStats | null {
    // No serve point: the match has no statistics, whatever the rest says.
    if (!toInt(row[`${side}_svpt`])) return null;
    return {
        aces: toInt(row[`${side}_ace`]),
        doubleFaults: toInt(row[`${side}_df`]),
        servePoints: toInt(row[`${side}_svpt`]),
        firstServesIn: toInt(row[`${side}_1stIn`]),
        firstServesWon: toInt(row[`${side}_1stWon`]),
        secondServesWon: toInt(row[`${side}_2ndWon`]),
        serviceGames: toInt(row[`${side}_SvGms`]),
        breakPointsSaved: toInt(row[`${side}_bpSaved`]),
        breakPointsFaced: toInt(row[`${side}_bpFaced`]),
    };
}
