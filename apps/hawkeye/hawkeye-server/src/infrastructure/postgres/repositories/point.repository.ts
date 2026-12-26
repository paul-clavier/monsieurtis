import type { MatchPoints } from "@/domain/point/point.entity";
import type { PointRepository } from "@/domain/point/point.repository";
import { checksumOf } from "@/utils/checksum";
import { Injectable } from "@nestjs/common";
import { insertMany, PostgresService } from "../postgres.service";

@Injectable()
export class PostgresPointRepository implements PointRepository {
    constructor(private readonly postgres: PostgresService) {}

    async saveSeason(season: number, matches: MatchPoints[]): Promise<void> {
        await this.clearOthers(season, matches);
        const changed = await this.findChanged(matches);
        if (changed.length === 0) return;
        const ids = changed.map(({ matchId }) => matchId);
        await this.postgres.transaction(async (client) => {
            for (const table of ["point", "game"]) {
                await client.query(
                    `DELETE FROM ${table} WHERE match_id = ANY($1)`,
                    [ids],
                );
            }
            await client.query(
                `UPDATE match SET point_source = n.source,
                     has_all_points = n.has_all, point_checksum = n.checksum
                 FROM unnest(
                     $1::int[], $2::point_source[], $3::boolean[], $4::text[]
                 ) AS n (id, source, has_all, checksum)
                 WHERE match.id = n.id`,
                [
                    ids,
                    changed.map(({ source }) => source),
                    changed.map(({ hasAllPoints }) => hasAllPoints),
                    changed.map(({ checksum }) => checksum),
                ],
            );
            await insertMany(
                client,
                "game",
                {
                    match_id: "int",
                    set_no: "smallint",
                    no: "smallint",
                    is_tie_break: "boolean",
                    served_by_winner: "boolean",
                    won_by_winner: "boolean",
                },
                changed.flatMap(({ matchId, games }) =>
                    games.map((game) => [
                        matchId,
                        game.setNo,
                        game.no,
                        game.isTieBreak,
                        game.servedByWinner,
                        game.wonByWinner,
                    ]),
                ),
            );
            await insertMany(
                client,
                "point",
                {
                    match_id: "int",
                    no: "smallint",
                    set_no: "smallint",
                    game_no: "smallint",
                    served_by_winner: "boolean",
                    won_by_winner: "boolean",
                    outcome: "point_outcome",
                    serve_no: "smallint",
                    serve_kmh: "smallint",
                    rally_length: "smallint",
                },
                changed.flatMap(({ matchId, points }) =>
                    points.map((point) => [
                        matchId,
                        point.no,
                        point.setNo,
                        point.gameNo,
                        point.servedByWinner,
                        point.wonByWinner,
                        point.outcome,
                        point.serveNo,
                        point.serveKmh,
                        point.rallyLength,
                    ]),
                ),
            );
        });
    }

    private async clearOthers(
        season: number,
        matches: MatchPoints[],
    ): Promise<void> {
        await this.postgres.transaction(async (client) => {
            const { rows } = await client.query<{ id: number }>(
                `UPDATE match m SET point_source = NULL, point_checksum = NULL,
                     has_all_points = false
                 FROM tournament t
                 WHERE t.id = m.tournament_id AND t.season_year = $1
                     AND m.point_source IS NOT NULL AND m.id <> ALL($2::int[])
                 RETURNING m.id`,
                [season, matches.map(({ matchId }) => matchId)],
            );
            if (rows.length === 0) return;
            for (const table of ["point", "game"]) {
                await client.query(
                    `DELETE FROM ${table} WHERE match_id = ANY($1)`,
                    [rows.map(({ id }) => id)],
                );
            }
        });
    }

    private async findChanged(
        matches: MatchPoints[],
    ): Promise<(MatchPoints & { checksum: string })[]> {
        const rows = await this.postgres.query<{
            id: number;
            checksum: string;
        }>(
            `SELECT id, point_checksum AS checksum FROM match
             WHERE id = ANY($1) AND point_checksum IS NOT NULL`,
            [matches.map(({ matchId }) => matchId)],
        );
        const saved = new Map(rows.map(({ id, checksum }) => [id, checksum]));
        return matches
            .map((match) => ({ ...match, checksum: checksumOf(match) }))
            .filter(({ matchId, checksum }) => saved.get(matchId) !== checksum);
    }
}
