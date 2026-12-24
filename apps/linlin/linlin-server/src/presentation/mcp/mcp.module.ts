import { IngredientDomainModule } from "@/domain/ingredient/ingredient.module";
import { SetupPhotoDomainModule } from "@/domain/setup-photo/setup-photo.module";
import { SetupDomainModule } from "@/domain/setup/setup.module";
import { TagDomainModule } from "@/domain/tag/tag.module";
import { Module } from "@nestjs/common";
import { McpController, McpMetadataController } from "./mcp.controller";
import { McpToolsFactory } from "./mcp.tools";

@Module({
    imports: [
        IngredientDomainModule,
        SetupDomainModule,
        SetupPhotoDomainModule,
        TagDomainModule,
    ],
    controllers: [McpController, McpMetadataController],
    providers: [McpToolsFactory],
})
export class McpModule {}
