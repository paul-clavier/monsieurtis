import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import type { TagRepository } from "@/domain/tag/tag.repository";
import { TagWithUsage } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface FetchTagUsagePort {
    viewer: Viewer;
}
export type FetchTagUsageResult = TagWithUsage[];

/** Every tag with its usage, for the tag management page. */
@Injectable()
export class FetchTagUsageUseCase implements UseCase<
    FetchTagUsagePort,
    FetchTagUsageResult
> {
    constructor(
        @Inject(TAG_REPOSITORY)
        private readonly tagRepository: TagRepository,
    ) {}

    async execute({ viewer }: FetchTagUsagePort): Promise<FetchTagUsageResult> {
        assertSignedIn(viewer);
        return this.tagRepository.getAllWithUsage({ visibleTo: viewer.userId });
    }
}
