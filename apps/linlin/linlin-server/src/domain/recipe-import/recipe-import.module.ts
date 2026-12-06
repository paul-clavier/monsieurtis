import { ImportRecipeUseCase } from "@/domain/use-cases/query/import-recipe.use-case";
import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { RecipeWebModule } from "@/infrastructure/recipe-web/recipe-web.module";
import { Module } from "@nestjs/common";

const USE_CASES = [ImportRecipeUseCase];

@Module({
    imports: [RepositoriesModule, RecipeWebModule],
    providers: [...USE_CASES],
    exports: [...USE_CASES],
})
export class RecipeImportDomainModule {}
