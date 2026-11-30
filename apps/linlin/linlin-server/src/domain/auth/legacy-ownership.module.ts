import { LEGACY_OWNER_ID } from "@/domain/injection-tokens";
import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { DynamicModule, Module } from "@nestjs/common";
import { LegacyOwnershipService } from "./legacy-ownership.service";

@Module({})
export class LegacyOwnershipModule {
    static forRoot(legacyOwnerId: string | undefined): DynamicModule {
        return {
            module: LegacyOwnershipModule,
            imports: [RepositoriesModule],
            providers: [
                { provide: LEGACY_OWNER_ID, useValue: legacyOwnerId },
                LegacyOwnershipService,
            ],
        };
    }
}
