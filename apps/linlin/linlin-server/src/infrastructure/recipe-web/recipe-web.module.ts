import { Module } from "@nestjs/common";
import { RecipeSourceClientProvider } from "./recipe-web.provider";

@Module({
    providers: [RecipeSourceClientProvider],
    exports: [RecipeSourceClientProvider],
})
export class RecipeWebModule {}
