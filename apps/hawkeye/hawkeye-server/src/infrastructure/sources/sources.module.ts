import { SOURCE_CLIENT } from "@/domain/injection-tokens";
import { Module } from "@nestjs/common";
import { HttpSourceClient } from "./http-source.client";
import { TournamentCatalogProvider } from "./tournament-catalog.provider";

const providers = [
    { provide: SOURCE_CLIENT, useClass: HttpSourceClient },
    TournamentCatalogProvider,
];

@Module({ providers, exports: providers })
export class SourcesModule {}
