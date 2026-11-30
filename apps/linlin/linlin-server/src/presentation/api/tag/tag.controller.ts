import type { Viewer } from "@/domain/auth/viewer";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import { Controller, Get } from "@nestjs/common";

@Controller("tags")
export class TagController {
    constructor(private readonly fetchTagsUseCase: FetchTagsUseCase) {}

    @Get("/")
    list(@CurrentViewer() viewer: Viewer) {
        return this.fetchTagsUseCase.execute({ viewer });
    }
}
