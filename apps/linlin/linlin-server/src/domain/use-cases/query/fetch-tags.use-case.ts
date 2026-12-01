import { viewerId, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import type { TagRepository } from "@/domain/tag/tag.repository";
import { TagTree } from "@monsieurtis/linlin-interfaces/domain/tag-tree";
import {
    TagCatalog,
    TagScope,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface FetchTagsPort {
    viewer: Viewer;
    scope: TagScope;
}
export type FetchTagsResult = TagCatalog;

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
     * `used`: tags of at least one setup the viewer can read, with their
     * ancestors (what filtering can match). `all`: the whole vocabulary, to
     * pick from when tagging. Groups come along when they hold a listed tag.
     */
    async execute({ viewer, scope }: FetchTagsPort): Promise<FetchTagsResult> {
        const [all, groups] = await Promise.all([
            this.tagRepository.getAll(),
            this.tagRepository.getGroups(),
        ]);
        let tags = all;
        if (scope === "used") {
            const used = await this.tagRepository.getUsed({
                visibleTo: viewerId(viewer),
            });
            const kept = new Set(
                new TagTree({ tags: all, groups }).withAncestors(
                    used.map((tag) => tag.name),
                ),
            );
            tags = all.filter((tag) => kept.has(tag.name));
        }
        const groupIds = new Set(tags.map((tag) => tag.groupId));
        return {
            tags,
            groups: groups.filter((group) => groupIds.has(group.id)),
        };
    }
}
