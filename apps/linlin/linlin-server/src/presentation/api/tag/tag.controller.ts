import type { Viewer } from "@/domain/auth/viewer";
import { CreateTagUseCase } from "@/domain/use-cases/mutate/create-tag.use-case";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import {
    TagCreate,
    TagFilters,
    type TagCreateDTO,
} from "@monsieurtis/linlin-interfaces/dto/tag.dto";
import { RequireAuth } from "@monsieurtis/ory-nest";
import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { z } from "zod";

@Controller("tags")
export class TagController {
    constructor(
        private readonly fetchTagsUseCase: FetchTagsUseCase,
        private readonly createTagUseCase: CreateTagUseCase,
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

    @Post("/")
    @RequireAuth()
    create(
        @CurrentViewer() viewer: Viewer,
        @Body(new ZodValidationPipe(TagCreate)) body: TagCreateDTO,
    ) {
        return this.createTagUseCase.execute({ viewer, tag: body });
    }
}
