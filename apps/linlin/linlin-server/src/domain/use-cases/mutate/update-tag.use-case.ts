import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import {
    TagAlreadyExistsError,
    TagCycleError,
    TagNotFoundError,
} from "@/domain/tag/tag.error";
import type { TagRepository } from "@/domain/tag/tag.repository";
import { TagTree } from "@monsieurtis/linlin-interfaces/domain/tag-tree";
import {
    Tag,
    TagUpdate,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface UpdateTagPort {
    viewer: Viewer;
    name: string;
    data: TagUpdate;
}
export type UpdateTagResult = Tag;

/** Tags are a shared vocabulary: admins tidy them up (see the controller). */
@Injectable()
export class UpdateTagUseCase implements UseCase<
    UpdateTagPort,
    UpdateTagResult
> {
    constructor(
        @Inject(TAG_REPOSITORY)
        private readonly tagRepository: TagRepository,
    ) {}

    async execute({
        viewer,
        name,
        data,
    }: UpdateTagPort): Promise<UpdateTagResult> {
        assertSignedIn(viewer);
        const tags = await this.tagRepository.getAll();
        const tree = new TagTree({ tags, groups: [] });
        const current = tree.get(name);
        if (!current) throw new TagNotFoundError(name);

        const renamed = data.name !== undefined && data.name !== name;
        if (renamed && tree.get(data.name!)) {
            throw new TagAlreadyExistsError(data.name!);
        }

        const moved =
            data.parentName !== undefined &&
            data.parentName !== current.parentName;
        if (moved && data.parentName !== null) {
            if (!tree.get(data.parentName!)) {
                throw new TagNotFoundError(data.parentName!);
            }
            if (tree.wouldCycle(name, data.parentName!)) {
                throw new TagCycleError(name, data.parentName!);
            }
        }

        return this.tagRepository.update(name, {
            name: renamed ? data.name : undefined,
            parentName: moved ? data.parentName : undefined,
            // A group lays out one parent's children: moving leaves it.
            groupName:
                data.groupName !== undefined
                    ? data.groupName
                    : moved
                      ? null
                      : undefined,
        });
    }
}
