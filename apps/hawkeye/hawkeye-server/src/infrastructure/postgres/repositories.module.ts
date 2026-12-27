import { DATABASE_URL } from "@/app.constants";
import {
    AGENT_QUESTION_REPOSITORY,
    DATASET_REPOSITORY,
    IMPORT_RUN_REPOSITORY,
    PALMARES_REPOSITORY,
    PLAYER_REPOSITORY,
    POINT_REPOSITORY,
    RANKING_REPOSITORY,
    RECORD_REPOSITORY,
    TOURNAMENT_CATALOG_REPOSITORY,
    TOURNAMENT_REPOSITORY,
} from "@/domain/injection-tokens";
import { Module } from "@nestjs/common";
import { PostgresService } from "./postgres.service";
import { PostgresAgentQuestionRepository } from "./repositories/agent-question.repository";
import { PostgresDatasetRepository } from "./repositories/dataset.repository";
import { PostgresImportRunRepository } from "./repositories/import-run.repository";
import { PostgresPalmaresRepository } from "./repositories/palmares.repository";
import { PostgresPlayerRepository } from "./repositories/player.repository";
import { PostgresPointRepository } from "./repositories/point.repository";
import { PostgresRankingRepository } from "./repositories/ranking.repository";
import { PostgresRecordRepository } from "./repositories/record.repository";
import { PostgresTournamentCatalogRepository } from "./repositories/tournament-catalog.repository";
import { PostgresTournamentRepository } from "./repositories/tournament.repository";

const repositories = [
    {
        provide: AGENT_QUESTION_REPOSITORY,
        useClass: PostgresAgentQuestionRepository,
    },
    { provide: DATASET_REPOSITORY, useClass: PostgresDatasetRepository },
    { provide: IMPORT_RUN_REPOSITORY, useClass: PostgresImportRunRepository },
    { provide: PALMARES_REPOSITORY, useClass: PostgresPalmaresRepository },
    { provide: PLAYER_REPOSITORY, useClass: PostgresPlayerRepository },
    { provide: POINT_REPOSITORY, useClass: PostgresPointRepository },
    { provide: RANKING_REPOSITORY, useClass: PostgresRankingRepository },
    { provide: RECORD_REPOSITORY, useClass: PostgresRecordRepository },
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
