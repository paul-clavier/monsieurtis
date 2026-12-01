import { TagDomainModule } from "@/domain/tag/tag.module";
import { Module } from "@nestjs/common";
import { TagGroupController } from "./tag-group.controller";
import { TagController } from "./tag.controller";

@Module({
    imports: [TagDomainModule],
    controllers: [TagController, TagGroupController],
})
export class TagApiModule {}
