import { MatchIngredientsUseCase } from "@/domain/use-cases/query/match-ingredients.use-case";
import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { Module } from "@nestjs/common";
import { IngredientUseCases } from "./ingredient.use-cases";

const USE_CASES = [IngredientUseCases, MatchIngredientsUseCase];

@Module({
    imports: [RepositoriesModule],
    providers: [...USE_CASES],
    exports: [...USE_CASES],
})
export class IngredientDomainModule {}
