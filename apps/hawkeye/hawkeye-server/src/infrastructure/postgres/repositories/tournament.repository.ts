import type {
    MatchToFind,
    TournamentDraw,
    TournamentRepository,
} from "@/domain/tournament/tournament.repository";
import { checksumOf } from "@/utils/checksum";
import type { MatchStats } from "@monsieurtis/hawkeye-interfaces/domain/match.entity";
import { Injectable } from "@nestjs/common";
import type { PoolClient } from "pg";
import { insertMany, PostgresService } from "../postgres.service";

@Injectable()
export class PostgresTournamentRepository implements TournamentRepository {
    constructor(private readonly postgres: PostgresService) {}

    async saveSeason(season: number, draws: TournamentDraw[]): Promise<void> {
        await this.postgres.transaction(async (client) => {
            await client.query(
                "INSERT INTO season (year) VALUES ($1) ON CONFLICT DO NOTHING",
                [season],
            );
            await deleteMissing(client, season, draws);
            const changed = await findChanged(client, season, draws);
            if (changed.length === 0) return;
            const idOf = await saveTournaments(client, season, changed);
            await saveEntries(client, idOf, changed);
            await saveMatches(client, idOf, changed);
        });
    }

    findMatchesOfSeason(season: number): Promise<MatchToFind[]> {
        return this.postgres.query<MatchToFind>(
            `SELECT m.id, t.name AS "tournamentName",
                    t.starts_on::text AS "startsOn", m.round, m.ending,
                    w.first_name || ' ' || w.last_name AS "winnerName",
                    l.first_name || ' ' || l.last_name AS "loserName",
                    coalesce(s.sets, '[]') AS sets
             FROM match m
             JOIN tournament t ON t.id = m.tournament_id
             JOIN player w ON w.id = m.winner_id
             JOIN player l ON l.id = m.loser_id
             LEFT JOIN LATERAL (
                 SELECT json_agg(json_build_object(
                     'no', no, 'winnerGames', winner_games,
                     'loserGames', loser_games,
                     'tieBreakLoserPoints', tie_break_loser_points
                 ) ORDER BY no) AS sets
                 FROM match_set WHERE match_id = m.id
             ) s ON true
             WHERE t.season_year = $1 AND t.category <> 'ITF'`,
            [season],
        );
    }
}

type ChangedDraw = TournamentDraw & { checksum: string };

async function deleteMissing(
    client: PoolClient,
    season: number,
    draws: TournamentDraw[],
): Promise<void> {
    await client.query(
        `DELETE FROM tournament
         WHERE season_year = $1 AND source_id <> ALL($2::text[])`,
        [season, draws.map((draw) => draw.sourceId)],
    );
}

/** Most draws are the same from one import to the next. */
async function findChanged(
    client: PoolClient,
    season: number,
    draws: TournamentDraw[],
): Promise<ChangedDraw[]> {
    const { rows } = await client.query<{
        source_id: string;
        checksum: string;
    }>("SELECT source_id, checksum FROM tournament WHERE season_year = $1", [
        season,
    ]);
    const saved = new Map(rows.map((row) => [row.source_id, row.checksum]));
    return draws
        .map((draw) => ({ ...draw, checksum: checksumOf(draw) }))
        .filter((draw) => saved.get(draw.sourceId) !== draw.checksum);
}

async function saveTournaments(
    client: PoolClient,
    season: number,
    draws: ChangedDraw[],
): Promise<Map<string, number>> {
    const columns = {
        source_id: "text",
        season_year: "smallint",
        name: "text",
        label: "text",
        sponsor_name: "text",
        city: "text",
        category: "tournament_category",
        points_class: "text",
        surface: "surface",
        draw_size: "smallint",
        starts_on: "date",
        is_name_reviewed: "boolean",
        checksum: "text",
    };
    const updates = Object.keys(columns).map(
        (name) => `${name} = excluded.${name}`,
    );
    await insertMany(
        client,
        "tournament",
        columns,
        draws.map((draw) => [
            draw.sourceId,
            season,
            draw.name,
            draw.label,
            draw.sponsorName,
            draw.city,
            draw.category,
            draw.pointsClass,
            draw.surface,
            draw.drawSize,
            draw.startsOn,
            draw.isNameReviewed,
            draw.checksum,
        ]),
        `ON CONFLICT (source_id) DO UPDATE SET ${updates.join(", ")}`,
    );
    const { rows } = await client.query<{ id: number; source_id: string }>(
        "SELECT id, source_id FROM tournament WHERE source_id = ANY($1)",
        [draws.map((draw) => draw.sourceId)],
    );
    return new Map(rows.map((row) => [row.source_id, row.id]));
}

async function saveEntries(
    client: PoolClient,
    idOf: Map<string, number>,
    draws: TournamentDraw[],
): Promise<void> {
    const ids = [...idOf.values()];
    await client.query("DELETE FROM stage WHERE tournament_id = ANY($1)", [
        ids,
    ]);
    await client.query("DELETE FROM entry WHERE tournament_id = ANY($1)", [
        ids,
    ]);
    await insertMany(
        client,
        "stage",
        { tournament_id: "int", round: "round", points: "smallint" },
        draws.flatMap(({ sourceId, stages }) =>
            stages.map(({ round, points }) => [
                idOf.get(sourceId),
                round,
                points,
            ]),
        ),
    );
    await insertMany(
        client,
        "entry",
        {
            tournament_id: "int",
            player_id: "int",
            seed: "smallint",
            entry_type: "text",
            reached: "round",
            points: "smallint",
        },
        draws.flatMap(({ sourceId, entries }) =>
            entries.map((entry) => [
                idOf.get(sourceId),
                entry.playerId,
                entry.seed,
                entry.entryType,
                entry.reached,
                entry.points,
            ]),
        ),
    );
}

async function saveMatches(
    client: PoolClient,
    idOf: Map<string, number>,
    draws: TournamentDraw[],
): Promise<void> {
    const ids = [...idOf.values()];
    // Matches keep their id, since their points hang on it.
    const columns = {
        tournament_id: "int",
        round: "round",
        no: "int",
        winner_id: "int",
        loser_id: "int",
        winner_rank: "smallint",
        loser_rank: "smallint",
        score: "text",
        ending: "match_ending",
        best_of: "smallint",
        minutes: "smallint",
    };
    const matches = draws.flatMap(({ sourceId, matches: all }) =>
        all.map((match) => ({ ...match, tournamentId: idOf.get(sourceId)! })),
    );
    const names = Object.keys(columns).join(", ");
    await client.query(
        `CREATE TEMP TABLE new_match ON COMMIT DROP AS
         SELECT ${names} FROM match WITH NO DATA`,
    );
    await insertMany(
        client,
        "new_match",
        columns,
        matches.map((match) => [
            match.tournamentId,
            match.round,
            match.no,
            match.winnerId,
            match.loserId,
            match.winnerRank,
            match.loserRank,
            match.score,
            match.ending,
            match.bestOf,
            match.minutes,
        ]),
    );
    await client.query("ANALYZE new_match");
    await client.query(
        `DELETE FROM match m WHERE m.tournament_id = ANY($1) AND NOT EXISTS (
             SELECT 1 FROM new_match n
             WHERE (n.tournament_id, n.round, n.winner_id, n.loser_id)
                 = (m.tournament_id, m.round, m.winner_id, m.loser_id)
         )`,
        [ids],
    );
    await client.query(
        `INSERT INTO match (${names}) SELECT ${names} FROM new_match
         ON CONFLICT (tournament_id, round, winner_id, loser_id) DO UPDATE SET
             no = excluded.no, winner_rank = excluded.winner_rank,
             loser_rank = excluded.loser_rank, score = excluded.score,
             ending = excluded.ending, best_of = excluded.best_of,
             minutes = excluded.minutes`,
    );
    const { rows } = await client.query<Record<string, string | number>>(
        `SELECT id, tournament_id, round, winner_id, loser_id
         FROM match WHERE tournament_id = ANY($1)`,
        [ids],
    );
    const matchIds = new Map(
        rows.map((row) => [
            `${row.tournament_id} ${row.round} ${row.winner_id} ${row.loser_id}`,
            Number(row.id),
        ]),
    );
    const saved = matches.map((match) => ({
        ...match,
        id: matchIds.get(
            `${match.tournamentId} ${match.round} ${match.winnerId} ${match.loserId}`,
        )!,
    }));
    const savedIds = saved.map(({ id }) => id);
    await client.query("DELETE FROM match_set WHERE match_id = ANY($1)", [
        savedIds,
    ]);
    await client.query("DELETE FROM match_stats WHERE match_id = ANY($1)", [
        savedIds,
    ]);
    await insertMany(
        client,
        "match_set",
        {
            match_id: "int",
            no: "smallint",
            winner_games: "smallint",
            loser_games: "smallint",
            tie_break_loser_points: "smallint",
        },
        saved.flatMap(({ id, sets }) =>
            sets.map((set) => [
                id,
                set.no,
                set.winnerGames,
                set.loserGames,
                set.tieBreakLoserPoints,
            ]),
        ),
    );
    await insertMany(
        client,
        "match_stats",
        {
            match_id: "int",
            is_winner: "boolean",
            aces: "smallint",
            double_faults: "smallint",
            serve_points: "smallint",
            first_serves_in: "smallint",
            first_serves_won: "smallint",
            second_serves_won: "smallint",
            service_games: "smallint",
            break_points_saved: "smallint",
            break_points_faced: "smallint",
        },
        saved.flatMap(({ id, winnerStats, loserStats }) => [
            ...(winnerStats ? [toStatsRow(id, true, winnerStats)] : []),
            ...(loserStats ? [toStatsRow(id, false, loserStats)] : []),
        ]),
    );
}

const toStatsRow = (id: number, isWinner: boolean, stats: MatchStats) => [
    id,
    isWinner,
    stats.aces,
    stats.doubleFaults,
    stats.servePoints,
    stats.firstServesIn,
    stats.firstServesWon,
    stats.secondServesWon,
    stats.serviceGames,
    stats.breakPointsSaved,
    stats.breakPointsFaced,
];
