import type { Viewer } from "@/domain/auth/viewer";
import { SetupUseCases } from "@/domain/setup/setup.use-cases";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import {
    Setup,
    SetupRelations,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import {
    SetupCreateBody,
    SetupFilters,
    SetupUpdate,
    type SetupCreateBodyDTO,
    type SetupUpdateDTO,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import {
    isPageRequest,
    makeListQuerySchema,
    parseInclude,
    toPageQuery,
    toQuery,
    type ListQueryInput,
} from "@monsieurtis/nest-rest-crud";
import { RequireAuth } from "@monsieurtis/ory-nest";
import {
    Body,
    Controller,
    Delete,
    Get,
    NotFoundException,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { z } from "zod";

const RELATION_KEYS = [
    "ingredients",
    "blocks",
    "subSetups",
    "parentSetups",
    "tags",
    "photos",
] as const satisfies ReadonlyArray<keyof SetupRelations>;
const SORT_FIELDS = [
    "name",
    "label",
    "cookingDuration",
    "heatingDuration",
    "restDuration",
    "capacity",
] as const satisfies ReadonlyArray<keyof Setup>;

type Filters = z.infer<typeof SetupFilters>;
type Relation = (typeof RELATION_KEYS)[number];

/**
 * Same routes as the generic CRUD controller, minus the bulk ones, with the
 * viewer threaded into every use case: reads are open to anonymous visitors
 * (public setups only), writes require sign-in and ownership.
 */
@Controller("setups")
export class SetupController {
    constructor(private readonly useCases: SetupUseCases) {}

    @Get("/")
    list(
        @CurrentViewer() viewer: Viewer,
        @Query(new ZodValidationPipe(makeListQuerySchema(SetupFilters)))
        query: ListQueryInput<Filters>,
    ) {
        if (isPageRequest(query)) {
            return this.useCases.getPage(
                viewer,
                toPageQuery<Setup, Filters, Relation>(
                    query,
                    RELATION_KEYS,
                    SORT_FIELDS,
                ),
            );
        }
        return this.useCases.getAll(
            viewer,
            toQuery<Setup, Filters, Relation>(
                query,
                RELATION_KEYS,
                SORT_FIELDS,
            ),
        );
    }

    @Get("/:id")
    async getOne(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
        @Query("include") include?: string,
    ) {
        const setup = await this.useCases.getOne(viewer, id, {
            include: parseInclude(include, RELATION_KEYS),
        });
        if (!setup) throw new NotFoundException(`Not found: ${id}`);
        return setup;
    }

    /** Every readable sub-setup, at any depth, each once. */
    @Get("/:id/descendants")
    async getDescendants(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        const descendants = await this.useCases.getDescendants(viewer, id);
        if (!descendants) throw new NotFoundException(`Not found: ${id}`);
        return descendants;
    }

    @Post("/")
    @RequireAuth()
    async create(
        @CurrentViewer() viewer: Viewer,
        @Body(new ZodValidationPipe(SetupCreateBody)) body: SetupCreateBodyDTO,
    ) {
        return { id: await this.useCases.create(viewer, body) };
    }

    @Patch("/:id")
    @RequireAuth()
    async update(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
        @Body(new ZodValidationPipe(SetupUpdate)) body: SetupUpdateDTO,
    ) {
        return { id: await this.useCases.update(viewer, id, body) };
    }

    @Delete("/:id")
    @RequireAuth()
    async delete(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        return { id: await this.useCases.delete(viewer, id) };
    }
}
