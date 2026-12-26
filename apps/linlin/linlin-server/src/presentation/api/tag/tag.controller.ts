import type { Viewer } from "@/domain/auth/viewer";
import { CreateTagUseCase } from "@/domain/use-cases/mutate/create-tag.use-case";
import { DeleteTagUseCase } from "@/domain/use-cases/mutate/delete-tag.use-case";
import { UpdateTagUseCase } from "@/domain/use-cases/mutate/update-tag.use-case";
import { FetchTagUsageUseCase } from "@/domain/use-cases/query/fetch-tag-usage.use-case";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { Permission } from "@/presentation/auth/permission.decorator";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import { Operation } from "@/presentation/openapi/operation.decorator";
import {
    TagCreate,
    TagFilters,
    TagUpdate,
    type TagCreateDTO,
    type TagUpdateDTO,
} from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import { RequireAuth } from "@monsieurtis/ory-nest";
import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Patch,
    Post,
    Query,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { z } from "zod";

const TAG_NAME = {
    name: { description: "Name of the tag.", schema: { type: "string" } },
};

@Controller("tags")
export class TagController {
    constructor(
        private readonly fetchTagsUseCase: FetchTagsUseCase,
        private readonly fetchTagUsageUseCase: FetchTagUsageUseCase,
        private readonly createTagUseCase: CreateTagUseCase,
        private readonly updateTagUseCase: UpdateTagUseCase,
        private readonly deleteTagUseCase: DeleteTagUseCase,
    ) {}

    /** `?scope=used` (default): tags on readable setups. `?scope=all`: every tag. */
    @Get("/")
    @Permission("linlin:read")
    @Operation({
        group: "tags",
        name: "list",
        summary: "List tags",
        query: [
            {
                name: "scope",
                description:
                    "`used`: tags of the setups you can read. `all`: every tag.",
                schema: {
                    type: "string",
                    enum: ["used", "all"],
                    default: "used",
                },
            },
        ],
        response: { schema: "TagCatalog" },
    })
    list(
        @CurrentViewer() viewer: Viewer,
        @Query(new ZodValidationPipe(TagFilters))
        query: z.infer<typeof TagFilters>,
    ) {
        return this.fetchTagsUseCase.execute({ viewer, scope: query.scope });
    }

    /** Every tag with usage counts, for the management page. */
    @Get("/usage")
    @Permission("linlin:read")
    @Operation({
        group: "tags",
        name: "usage",
        summary: "List tags with how much they are used",
        response: { schema: "TagUsageCatalog" },
    })
    @RequireAuth()
    usage(@CurrentViewer() viewer: Viewer) {
        return this.fetchTagUsageUseCase.execute({ viewer });
    }

    @Post("/")
    @Permission("linlin:write")
    @Operation({
        group: "tags",
        name: "create",
        summary: "Create a tag",
        body: "TagCreate",
        response: { schema: "Tag", status: 201 },
        errors: [404, 409],
    })
    create(
        @CurrentViewer() viewer: Viewer,
        @Body(new ZodValidationPipe(TagCreate)) body: TagCreateDTO,
    ) {
        return this.createTagUseCase.execute({ viewer, tag: body });
    }

    @Patch("/:name")
    @Permission("linlin:catalog")
    @Operation({
        group: "tags",
        name: "update",
        summary: "Rename or move a tag",
        description:
            "For everyone: the setups and ingredients that have it follow.",
        params: TAG_NAME,
        body: "TagUpdate",
        response: { schema: "Tag" },
        errors: [404, 409],
    })
    update(
        @CurrentViewer() viewer: Viewer,
        @Param("name") name: string,
        @Body(new ZodValidationPipe(TagUpdate)) body: TagUpdateDTO,
    ) {
        return this.updateTagUseCase.execute({ viewer, name, data: body });
    }

    @Delete("/:name")
    @Permission("linlin:catalog")
    @Operation({
        group: "tags",
        name: "delete",
        summary: "Delete a tag",
        description: "For everyone.",
        params: TAG_NAME,
        response: { schema: "TagName" },
        errors: [404],
    })
    async delete(@CurrentViewer() viewer: Viewer, @Param("name") name: string) {
        await this.deleteTagUseCase.execute({ viewer, name });
        return { name };
    }
}
