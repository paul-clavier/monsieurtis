import type { Viewer } from "@/domain/auth/viewer";
import { UpdateTagGroupUseCase } from "@/domain/use-cases/mutate/update-tag-group.use-case";
import { Permission } from "@/presentation/auth/permission.decorator";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import { Operation } from "@/presentation/openapi/operation.decorator";
import {
    TagGroupUpdate,
    type TagGroupUpdateDTO,
} from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import { Body, Controller, Param, ParseUUIDPipe, Patch } from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";

/**
 * Groups are created by naming them on a tag and deleted once empty: only
 * renaming and reordering are exposed.
 */
@Controller("tag-groups")
export class TagGroupController {
    constructor(
        private readonly updateTagGroupUseCase: UpdateTagGroupUseCase,
    ) {}

    @Patch("/:id")
    @Permission("linlin:catalog")
    @Operation({
        group: "tags",
        name: "update_group",
        summary: "Rename or move a group of tags",
        params: { id: { description: "Id of the group." } },
        body: "TagGroupUpdate",
        response: { schema: "TagGroup" },
        errors: [404, 409],
    })
    update(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
        @Body(new ZodValidationPipe(TagGroupUpdate)) body: TagGroupUpdateDTO,
    ) {
        return this.updateTagGroupUseCase.execute({ viewer, id, data: body });
    }
}
