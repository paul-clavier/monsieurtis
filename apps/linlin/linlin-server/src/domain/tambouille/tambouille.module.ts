import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { Module } from "@nestjs/common";
import { TambouilleUseCases } from "./tambouille.use-cases";

@Module({
    imports: [RepositoriesModule],
    providers: [TambouilleUseCases],
    exports: [TambouilleUseCases],
})
export class TambouilleDomainModule {}
