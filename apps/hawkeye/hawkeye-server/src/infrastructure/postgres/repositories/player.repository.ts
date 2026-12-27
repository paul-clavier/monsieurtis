import type {
    PlayerRepository,
    RankedPlayer,
} from "@/domain/player/player.repository";
import type { Player } from "@monsieurtis/hawkeye-interfaces/domain/player.entity";
import { Injectable } from "@nestjs/common";
import { insertMany, PostgresService } from "../postgres.service";

@Injectable()
export class PostgresPlayerRepository implements PlayerRepository {
    constructor(private readonly postgres: PostgresService) {}

    async saveMany(players: Player[]): Promise<void> {
        await this.postgres.transaction((client) =>
            insertMany(
                client,
                "player",
                {
                    id: "int",
                    first_name: "text",
                    last_name: "text",
                    hand: "text",
                    born_on: "date",
                    country: "text",
                    height_cm: "smallint",
                },
                players.map((player) => [
                    player.id,
                    player.firstName,
                    player.lastName,
                    player.hand,
                    player.bornOn,
                    player.country,
                    player.heightCm,
                ]),
                // A row written again takes its space twice, until a vacuum.
                `WHERE NOT EXISTS (
                     SELECT 1 FROM player p WHERE p.id = new.id AND
                         (p.first_name, p.last_name, p.hand, p.born_on,
                             p.country, p.height_cm)
                         IS NOT DISTINCT FROM (new.first_name, new.last_name,
                             new.hand, new.born_on, new.country, new.height_cm)
                 )
                 ON CONFLICT (id) DO UPDATE SET
                    first_name = excluded.first_name,
                    last_name = excluded.last_name,
                    hand = excluded.hand,
                    born_on = excluded.born_on,
                    country = excluded.country,
                    height_cm = excluded.height_cm`,
            ),
        );
    }

    findAll(): Promise<RankedPlayer[]> {
        return this.postgres.query<RankedPlayer>(
            `SELECT id, first_name AS "firstName", last_name AS "lastName", hand,
                    born_on::text AS "bornOn", country, height_cm AS "heightCm",
                    coalesce(r.weeks, 0)::int AS "weeksRanked"
             FROM player LEFT JOIN (
                 SELECT player_id, count(*) AS weeks
                 FROM ranking_snapshot GROUP BY 1
             ) r ON r.player_id = id`,
        );
    }

    async findById(id: number): Promise<Player | null> {
        const [player] = await this.postgres.query<Player>(
            `SELECT id, first_name AS "firstName", last_name AS "lastName", hand,
                    born_on::text AS "bornOn", country, height_cm AS "heightCm"
             FROM player WHERE id = $1`,
            [id],
        );
        return player ?? null;
    }

    async findIds(): Promise<Set<number>> {
        const rows = await this.postgres.query<{ id: number }>(
            "SELECT id FROM player",
        );
        return new Set(rows.map(({ id }) => id));
    }
}
