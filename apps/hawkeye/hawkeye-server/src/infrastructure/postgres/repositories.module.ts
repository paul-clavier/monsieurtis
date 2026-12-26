import { DATABASE_URL } from "@/app.constants";
import {
    IMPORT_RUN_REPOSITORY,
    PLAYER_REPOSITORY,
    POINT_REPOSITORY,
    RANKING_REPOSITORY,
    TOURNAMENT_CATALOG_REPOSITORY,
    TOURNAMENT_REPOSITORY,
} from "@/domain/injection-tokens";
import { Module } from "@nestjs/common";
import { PostgresService } from "./postgres.service";
import { PostgresImportRunRepository } from "./repositories/import-run.repository";
import { PostgresPlayerRepository } from "./repositories/player.repository";
import { PostgresPointRepository } from "./repositories/point.repository";
import { PostgresRankingRepository } from "./repositories/ranking.repository";
import { PostgresTournamentCatalogRepository } from "./repositories/tournament-catalog.repository";
import { PostgresTournamentRepository } from "./repositories/tournament.repository";

const repositories = [
    { provide: IMPORT_RUN_REPOSITORY, useClass: PostgresImportRunRepository },
    { provide: PLAYER_REPOSITORY, useClass: PostgresPlayerRepository },
    { provide: POINT_REPOSITORY, useClass: PostgresPointRepository },
    { provide: RANKING_REPOSITORY, useClass: PostgresRankingRepository },
    {
        provide: TOURNAMENT_CATALOG_REPOSITORY,
        useClass: PostgresTournamentCatalogRepository,
    },
    { provide: TOURNAMENT_REPOSITORY, useClass: PostgresTournamentRepository },
];

@Module({
    providers: [
        {
            provide: PostgresService,
            useFactory: () => new PostgresService(DATABASE_URL),
        },
        ...repositories,
    ],
    exports: repositories.map(({ provide }) => provide),
})
export class RepositoriesModule {}
