import type { Viewer } from "@/domain/auth/viewer";
import { CreateTagUseCase } from "@/domain/use-cases/mutate/create-tag.use-case";
import { DeleteTagUseCase } from "@/domain/use-cases/mutate/delete-tag.use-case";
import { UpdateTagUseCase } from "@/domain/use-cases/mutate/update-tag.use-case";
import { FetchTagUsageUseCase } from "@/domain/use-cases/query/fetch-tag-usage.use-case";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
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
    list(
        @CurrentViewer() viewer: Viewer,
        @Query(new ZodValidationPipe(TagFilters))
        query: z.infer<typeof TagFilters>,
    ) {
        return this.fetchTagsUseCase.execute({ viewer, scope: query.scope });
    }

    /** Every tag with usage counts, for the management page. */
    @Get("/usage")
    @RequireAuth()
    usage(@CurrentViewer() viewer: Viewer) {
        return this.fetchTagUsageUseCase.execute({ viewer });
    }

    @Post("/")
    @RequireAuth()
    create(
        @CurrentViewer() viewer: Viewer,
        @Body(new ZodValidationPipe(TagCreate)) body: TagCreateDTO,
    ) {
        return this.createTagUseCase.execute({ viewer, tag: body });
    }

    @Patch("/:name")
    @RequireAuth()
    update(
        @CurrentViewer() viewer: Viewer,
        @Param("name") name: string,
        @Body(new ZodValidationPipe(TagUpdate)) body: TagUpdateDTO,
    ) {
        return this.updateTagUseCase.execute({ viewer, name, data: body });
    }

    @Delete("/:name")
    @RequireAuth()
    async delete(@CurrentViewer() viewer: Viewer, @Param("name") name: string) {
        await this.deleteTagUseCase.execute({ viewer, name });
        return { name };
    }
}
