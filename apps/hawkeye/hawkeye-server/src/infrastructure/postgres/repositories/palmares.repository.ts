import type { PalmaresRepository } from "@/domain/palmares/palmares.repository";
import type { NamedTournament } from "@/domain/palmares/slug";
import { TEAM_CATEGORIES } from "@monsieurtis/hawkeye-interfaces/domain/palmares.entity";
import { Injectable } from "@nestjs/common";
import { PostgresService } from "../postgres.service";

type Tournament = Awaited<ReturnType<PalmaresRepository["findSeason"]>>[number];
type Draw = NonNullable<Awaited<ReturnType<PalmaresRepository["findDraw"]>>>;

const finalist = (player: string, entry: string) => `json_build_object(
    'id', ${player}.id, 'firstName', ${player}.first_name,
    'lastName', ${player}.last_name, 'country', ${player}.country,
    'seed', ${entry}.seed, 'points', ${entry}.points)`;

/** A tournament `t` and its final. For a team, a final is several matches. */
const TOURNAMENT = `t.id, t.season_year AS season, t.name, t.label,
    t.sponsor_name AS "sponsorName", t.city, t.category, t.surface,
    t.draw_size AS "drawSize", t.starts_on::text AS "startsOn",
    CASE WHEN f.id IS NOT NULL THEN json_build_object(
        'winner', ${finalist("w", "ew")}, 'loser', ${finalist("l", "el")},
        'score', f.score, 'ending', f.ending
    ) END AS final`;
const FROM = `tournament t
    LEFT JOIN match f ON f.tournament_id = t.id AND f.round = 'F'
        AND t.category <> ALL('{${TEAM_CATEGORIES.join(",")}}')
    LEFT JOIN player w ON w.id = f.winner_id
    LEFT JOIN player l ON l.id = f.loser_id
    LEFT JOIN entry ew ON ew.tournament_id = t.id AND ew.player_id = w.id
    LEFT JOIN entry el ON el.tournament_id = t.id AND el.player_id = l.id`;

@Injectable()
export class PostgresPalmaresRepository implements PalmaresRepository {
    constructor(private readonly postgres: PostgresService) {}

    async findSeasons(): Promise<number[]> {
        const rows = await this.postgres.query<{ year: number }>(
            `SELECT year FROM season s
             WHERE EXISTS (SELECT FROM tournament WHERE season_year = s.year)
             ORDER BY 1 DESC`,
        );
        return rows.map(({ year }) => year);
    }

    findNames(
        filter: Parameters<PalmaresRepository["findNames"]>[0],
    ): Promise<NamedTournament[]> {
        const [where, value] =
            "season" in filter
                ? ["season_year = $1::int", filter.season]
                : [
                      "category = ANY($1::tournament_category[])",
                      filter.categories,
                  ];
        // One that is added keeps the numbers of the ones before.
        return this.postgres.query<NamedTournament>(
            `SELECT id, season_year AS season, name, label, category
             FROM tournament WHERE ${where} ORDER BY starts_on, source_id`,
            [value],
        );
    }

    findSeason(
        season: number,
        {
            categories,
            surfaces,
        }: Parameters<PalmaresRepository["findSeason"]>[1],
    ): Promise<Tournament[]> {
        return this.postgres.query<Tournament>(
            `SELECT ${TOURNAMENT} FROM ${FROM}
             WHERE t.season_year = $1::int
               AND (cardinality($2::text[]) = 0 OR t.category::text = ANY($2))
               AND (cardinality($3::text[]) = 0 OR t.surface::text = ANY($3))
             ORDER BY t.starts_on, t.category, t.name, t.label`,
            [season, categories, surfaces],
        );
    }

    async findDraw(id: number): Promise<Draw | null> {
        const [draw] = await this.postgres.query<Draw>(
            `SELECT ${TOURNAMENT},
                coalesce((
                    SELECT json_agg(json_build_object(
                        'round', round, 'points', points) ORDER BY round)
                    FROM stage WHERE tournament_id = t.id
                ), '[]') AS stages,
                coalesce((
                    SELECT json_agg(json_build_object(
                        'id', p.id, 'firstName', p.first_name,
                        'lastName', p.last_name, 'country', p.country,
                        'seed', e.seed, 'entryType', e.entry_type,
                        'points', e.points) ORDER BY e.seed, p.id)
                    FROM entry e JOIN player p ON p.id = e.player_id
                    WHERE e.tournament_id = t.id
                ), '[]') AS players,
                coalesce((
                    SELECT json_agg(json_build_object(
                        'id', m.id, 'round', m.round, 'no', m.no,
                        'winnerId', m.winner_id, 'loserId', m.loser_id,
                        'score', m.score, 'ending', m.ending,
                        'minutes', m.minutes, 'sets', coalesce(s.sets, '[]')
                    ) ORDER BY m.round, m.no, m.id)
                    FROM match m LEFT JOIN LATERAL (
                        SELECT json_agg(json_build_object(
                            'winnerGames', winner_games,
                            'loserGames', loser_games,
                            'tieBreakLoserPoints', tie_break_loser_points
                        ) ORDER BY no) AS sets
                        FROM match_set WHERE match_id = m.id
                    ) s ON true
                    WHERE m.tournament_id = t.id
                ), '[]') AS matches
             FROM ${FROM} WHERE t.id = $1`,
            [id],
        );
        return draw ?? null;
    }

    findEditions(
        name: string,
        categories: Parameters<PalmaresRepository["findEditions"]>[1],
    ): Promise<Tournament[]> {
        return this.postgres.query<Tournament>(
            `SELECT ${TOURNAMENT} FROM ${FROM}
             WHERE t.name = $1 AND t.category::text = ANY($2)
             ORDER BY t.starts_on DESC`,
            [name, categories],
        );
    }
}
