import type { Viewer } from "@/domain/auth/viewer";
import { TambouilleUseCases } from "@/domain/tambouille/tambouille.use-cases";
import { Permission } from "@/presentation/auth/permission.decorator";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import { Operation } from "@/presentation/openapi/operation.decorator";
import {
    TambouilleCreate,
    TambouilleUpdate,
    type TambouilleCreateDTO,
    type TambouilleUpdateDTO,
} from "@monsieurtis/linlin-interfaces/dto/tambouille.dto";
import { RequireAuth } from "@monsieurtis/ory-nest";
import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";

const COOK_UP_ID = { id: { description: "Id of the cook-up." } };

/** The viewer's own tambouilles (cook-ups). */
@Controller("tambouilles")
@RequireAuth()
export class TambouilleController {
    constructor(private readonly useCases: TambouilleUseCases) {}

    @Get("/")
    @Permission("linlin:read")
    @Operation({
        group: "cook-ups",
        name: "list",
        summary: "List your cook-ups",
        description: "The latest first.",
        response: { list: "CookUp" },
    })
    list(@CurrentViewer() viewer: Viewer) {
        return this.useCases.getAll(viewer);
    }

    /** With its shopping, pantry and cooking lists. */
    @Get("/:id")
    @Permission("linlin:read")
    @Operation({
        group: "cook-ups",
        name: "get",
        summary: "Get a cook-up and its plan",
        description:
            "With what to buy, what to check in the cupboard, and the setups to make in order.",
        params: COOK_UP_ID,
        response: { schema: "CookUpDetail" },
        errors: [404],
    })
    fetchOne(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        return this.useCases.getOne(viewer, id);
    }

    @Post("/")
    @Permission("linlin:write")
    @Operation({
        group: "cook-ups",
        name: "create",
        summary: "Plan a cook-up",
        body: "CookUpCreate",
        response: { schema: "Id", status: 201 },
        errors: [404],
    })
    async create(
        @CurrentViewer() viewer: Viewer,
        @Body(new ZodValidationPipe(TambouilleCreate))
        body: TambouilleCreateDTO,
    ) {
        return { id: await this.useCases.create(viewer, body) };
    }

    @Patch("/:id")
    @Permission("linlin:write")
    @Operation({
        group: "cook-ups",
        name: "update",
        summary: "Update a cook-up",
        description:
            "What you leave out doesn't change. `setupIds` replaces the whole list.",
        params: COOK_UP_ID,
        body: "CookUpUpdate",
        response: { schema: "Id" },
        errors: [404],
    })
    async update(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
        @Body(new ZodValidationPipe(TambouilleUpdate))
        body: TambouilleUpdateDTO,
    ) {
        return { id: await this.useCases.update(viewer, id, body) };
    }

    @Delete("/:id")
    @Permission("linlin:write")
    @Operation({
        group: "cook-ups",
        name: "delete",
        mcp: false,
        summary: "Delete a cook-up",
        params: COOK_UP_ID,
        response: { schema: "Id" },
        errors: [404],
    })
    async delete(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        return { id: await this.useCases.delete(viewer, id) };
    }
}
