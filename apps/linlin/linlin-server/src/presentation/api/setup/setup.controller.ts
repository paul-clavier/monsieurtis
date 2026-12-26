import type { Viewer } from "@/domain/auth/viewer";
import { SetupUseCases } from "@/domain/setup/setup.use-cases";
import { Permission } from "@/presentation/auth/permission.decorator";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import {
    includeParam,
    listParams,
    Operation,
} from "@/presentation/openapi/operation.decorator";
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

const SETUP_ID = { id: { description: "Id of the setup." } };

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
    @Permission("linlin:read")
    @Operation({
        group: "setups",
        name: "list",
        summary: "List setups",
        description: "The public setups, and your own when you're signed in.",
        query: [
            {
                name: "filters[search]",
                alias: "search",
                description: "Words to look for.",
                schema: { type: "string", minLength: 1 },
            },
            {
                name: "filters[tagsAll]",
                alias: "tagsAll",
                description: "Has all these tags, or tags below them.",
                schema: { type: "array", items: { type: "string" } },
            },
            {
                name: "filters[tagsAny]",
                alias: "tagsAny",
                description: "Has one of these tags, or a tag below one.",
                schema: { type: "array", items: { type: "string" } },
            },
            {
                name: "filters[root]",
                alias: "root",
                description:
                    "`true`: dishes only. `false`: only the parts made for other setups.",
                schema: { type: "string", enum: ["true", "false"] },
            },
            {
                name: "filters[visibility]",
                alias: "visibility",
                description:
                    "`public`: the public ones. `private`: your private ones.",
                schema: { type: "string", enum: ["public", "private"] },
            },
            includeParam(RELATION_KEYS),
            ...listParams(SORT_FIELDS),
        ],
        response: { listOrPage: "SetupDetail", page: "SetupPage" },
    })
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
    @Permission("linlin:read")
    @Operation({
        group: "setups",
        name: "get",
        summary: "Get a setup",
        params: SETUP_ID,
        query: [includeParam(RELATION_KEYS)],
        response: { schema: "SetupDetail" },
        errors: [404],
    })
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
    @Permission("linlin:read")
    @Operation({
        group: "setups",
        name: "descendants",
        summary: "Get the setups a setup is made of",
        description:
            "Every setup used in it, and in those in turn, each once, with their ingredients and write-up.",
        params: SETUP_ID,
        response: { list: "SetupDetail" },
        errors: [404],
    })
    async getDescendants(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        const descendants = await this.useCases.getDescendants(viewer, id);
        if (!descendants) throw new NotFoundException(`Not found: ${id}`);
        return descendants;
    }

    @Post("/")
    @Permission("linlin:write")
    @Operation({
        group: "setups",
        name: "create",
        summary: "Create a setup",
        description:
            "You own it, and it is private unless `isPublic` is set. Ingredients are given by the id they have in the catalog.",
        body: "SetupCreate",
        response: { schema: "Id", status: 201 },
        errors: [404, 409, 422],
    })
    async create(
        @CurrentViewer() viewer: Viewer,
        @Body(new ZodValidationPipe(SetupCreateBody)) body: SetupCreateBodyDTO,
    ) {
        return { id: await this.useCases.create(viewer, body) };
    }

    @Patch("/:id")
    @Permission("linlin:write")
    @Operation({
        group: "setups",
        name: "update",
        summary: "Update one of your setups",
        description:
            "What you leave out doesn't change. `tagNames`, `ingredients` and `blocks` replace the whole list.",
        params: SETUP_ID,
        body: "SetupUpdate",
        response: { schema: "Id" },
        errors: [403, 404, 409, 422],
    })
    async update(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
        @Body(new ZodValidationPipe(SetupUpdate)) body: SetupUpdateDTO,
    ) {
        return { id: await this.useCases.update(viewer, id, body) };
    }

    @Delete("/:id")
    @Permission("linlin:write")
    @Operation({
        group: "setups",
        name: "delete",
        mcp: false,
        summary: "Delete one of your setups",
        params: SETUP_ID,
        response: { schema: "Id" },
        errors: [403, 404],
    })
    async delete(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        return { id: await this.useCases.delete(viewer, id) };
    }
}
