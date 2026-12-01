import { viewerId, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import type { TagRepository } from "@/domain/tag/tag.repository";
import {
    Tag,
    TagScope,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface FetchTagsPort {
    viewer: Viewer;
    scope: TagScope;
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

    /**
     * `used`: tags of at least one setup the viewer can read (what filtering
     * can match). `all`: the whole vocabulary, to pick from when tagging.
     */
    execute({ viewer, scope }: FetchTagsPort): Promise<FetchTagsResult> {
        return scope === "all"
            ? this.tagRepository.getAll()
            : this.tagRepository.getUsed({ visibleTo: viewerId(viewer) });
    }
}
