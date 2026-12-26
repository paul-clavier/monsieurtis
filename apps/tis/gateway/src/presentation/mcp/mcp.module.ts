import { ToolDomainModule } from "@/domain/tool/tool.module";
import { Module } from "@nestjs/common";
import { McpController, McpMetadataController } from "./mcp.controller";

@Module({
    imports: [ToolDomainModule],
    controllers: [McpController, McpMetadataController],
})
export class McpModule {}
