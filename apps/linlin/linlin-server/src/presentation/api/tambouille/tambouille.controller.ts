import type { Viewer } from "@/domain/auth/viewer";
import { TambouilleUseCases } from "@/domain/tambouille/tambouille.use-cases";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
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

/** The viewer's own tambouilles (cook-ups). */
@Controller("tambouilles")
@RequireAuth()
export class TambouilleController {
    constructor(private readonly useCases: TambouilleUseCases) {}

    @Get("/")
    list(@CurrentViewer() viewer: Viewer) {
        return this.useCases.getAll(viewer);
    }

    /** With its shopping, pantry and cooking lists. */
    @Get("/:id")
    fetchOne(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        return this.useCases.getOne(viewer, id);
    }

    @Post("/")
    async create(
        @CurrentViewer() viewer: Viewer,
        @Body(new ZodValidationPipe(TambouilleCreate))
        body: TambouilleCreateDTO,
    ) {
        return { id: await this.useCases.create(viewer, body) };
    }

    @Patch("/:id")
    async update(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
        @Body(new ZodValidationPipe(TambouilleUpdate))
        body: TambouilleUpdateDTO,
    ) {
        return { id: await this.useCases.update(viewer, id, body) };
    }

    @Delete("/:id")
    async delete(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        return { id: await this.useCases.delete(viewer, id) };
    }
}
