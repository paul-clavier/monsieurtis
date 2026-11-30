import { viewerId, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import type { TagRepository } from "@/domain/tag/tag.repository";
import { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface FetchTagsPort {
    viewer: Viewer;
}
export type FetchTagsResult = Tag[];

@Injectable()
export class FetchTagsUseCase implements UseCase<
    FetchTagsPort,
    FetchTagsResult
> {
    constructor(
        @Inject(TAG_REPOSITORY)
        private readonly tagRepository: TagRepository,
    ) {}

    /** Tags used by at least one setup the viewer can read. */
    execute(port: FetchTagsPort): Promise<FetchTagsResult> {
        return this.tagRepository.getAll({ visibleTo: viewerId(port.viewer) });
    }
}
