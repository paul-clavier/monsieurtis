import type { Viewer } from "@/domain/auth/viewer";
import { SetupViewUseCases } from "@/domain/setup-view/setup-view.use-cases";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import {
    SetupViewCreate,
    SetupViewUpdate,
    type SetupViewCreateDTO,
} from "@monsieurtis/linlin-interfaces/dto/setup-view.dto";
import { SortSchema } from "@monsieurtis/nest-rest-crud";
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
    Query,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";
import { z } from "zod";

const SortQuery = z.object({
    sort: z
        .preprocess(
            (value) => {
                if (typeof value !== "string") return value;
                const [field, direction] = value.split(":");
                return field === "name" && direction
                    ? { field, direction }
                    : undefined;
            },
            SortSchema.extend({ field: z.literal("name") }).optional(),
        )
        .optional(),
});

/** The viewer's own saved views. Anonymous visitors have none. */
@Controller("setup-views")
export class SetupViewController {
    constructor(private readonly useCases: SetupViewUseCases) {}

    @Get("/")
    list(
        @CurrentViewer() viewer: Viewer,
        @Query(new ZodValidationPipe(SortQuery))
        query: z.infer<typeof SortQuery>,
    ) {
        return this.useCases.getAll(viewer, query);
    }

    @Post("/")
    @RequireAuth()
    async create(
        @CurrentViewer() viewer: Viewer,
        @Body(new ZodValidationPipe(SetupViewCreate)) body: SetupViewCreateDTO,
    ) {
        return { id: await this.useCases.create(viewer, body) };
    }

    @Patch("/:id")
    @RequireAuth()
    async update(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
        @Body(new ZodValidationPipe(SetupViewUpdate))
        body: Partial<SetupViewCreateDTO>,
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
