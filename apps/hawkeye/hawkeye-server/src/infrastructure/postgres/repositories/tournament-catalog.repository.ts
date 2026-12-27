import type {
    TournamentAlias,
    TournamentCatalogRepository,
    TournamentFacts,
} from "@/domain/tournament/tournament-catalog";
import { Injectable } from "@nestjs/common";
import { PostgresService } from "../postgres.service";

@Injectable()
export class PostgresTournamentCatalogRepository implements TournamentCatalogRepository {
    constructor(private readonly postgres: PostgresService) {}

    findAliases() {
        return this.postgres.query<TournamentAlias>(
            `SELECT source_key AS "sourceKey", name, label FROM tournament_alias`,
        );
    }

    findFacts() {
        return this.postgres.query<TournamentFacts & { sourceId: string }>(
            `SELECT source_id AS "sourceId", category,
                    points_class AS "pointsClass",
                    sponsor_name AS "sponsorName", city
             FROM tournament_fact`,
        );
    }
}
