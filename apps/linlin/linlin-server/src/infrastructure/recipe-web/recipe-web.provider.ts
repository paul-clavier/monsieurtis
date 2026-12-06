import { RECIPE_SOURCE_CLIENT } from "@/domain/injection-tokens";
import type { RecipeSourceClient } from "@/domain/recipe-import/recipe-source.client";
import { Provider } from "@nestjs/common";
import { WebRecipeSourceClient } from "./recipe-web.client";

export const RecipeSourceClientProvider: Provider<RecipeSourceClient> = {
    provide: RECIPE_SOURCE_CLIENT,
    useClass: WebRecipeSourceClient,
};
