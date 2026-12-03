import { CreateTagUseCase } from "@/domain/use-cases/mutate/create-tag.use-case";
import { DeleteTagUseCase } from "@/domain/use-cases/mutate/delete-tag.use-case";
import { UpdateTagGroupUseCase } from "@/domain/use-cases/mutate/update-tag-group.use-case";
import { UpdateTagUseCase } from "@/domain/use-cases/mutate/update-tag.use-case";
import { FetchTagUsageUseCase } from "@/domain/use-cases/query/fetch-tag-usage.use-case";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { Module } from "@nestjs/common";

const USE_CASES = [
    FetchTagsUseCase,
    FetchTagUsageUseCase,
    CreateTagUseCase,
    UpdateTagUseCase,
    DeleteTagUseCase,
    UpdateTagGroupUseCase,
];

@Module({
    imports: [RepositoriesModule],
    providers: [...USE_CASES],
    exports: [...USE_CASES],
})
export class TagDomainModule {}
