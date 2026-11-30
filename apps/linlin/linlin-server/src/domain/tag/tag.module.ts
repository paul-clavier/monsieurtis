import { CreateTagUseCase } from "@/domain/use-cases/mutate/create-tag.use-case";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { Module } from "@nestjs/common";

const USE_CASES = [FetchTagsUseCase, CreateTagUseCase];

@Module({
    imports: [RepositoriesModule],
    providers: [...USE_CASES],
    exports: [...USE_CASES],
})
export class TagDomainModule {}
