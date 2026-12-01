import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import {
    TagGroupAlreadyExistsError,
    TagGroupNotFoundError,
} from "@/domain/tag/tag.error";
import type { TagRepository } from "@/domain/tag/tag.repository";
import {
    TagGroup,
    TagGroupUpdate,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface UpdateTagGroupPort {
    viewer: Viewer;
    id: string;
    data: TagGroupUpdate;
}
export type UpdateTagGroupResult = TagGroup;

/** Renames or reorders a group. Any signed-in user can, like tags. */
@Injectable()
export class UpdateTagGroupUseCase implements UseCase<
    UpdateTagGroupPort,
    UpdateTagGroupResult
> {
    constructor(
        @Inject(TAG_REPOSITORY)
        private readonly tagRepository: TagRepository,
    ) {}

    async execute({
        viewer,
        id,
        data,
    }: UpdateTagGroupPort): Promise<UpdateTagGroupResult> {
        assertSignedIn(viewer);
        const group = await this.tagRepository.findGroup(id);
        if (!group) throw new TagGroupNotFoundError(id);
        if (data.name !== undefined && data.name !== group.name) {
            const siblings = (await this.tagRepository.getGroups()).filter(
                (other) => other.parentName === group.parentName,
            );
            if (siblings.some((other) => other.name === data.name)) {
                throw new TagGroupAlreadyExistsError(data.name);
            }
        }
        return this.tagRepository.updateGroup(id, {
            name: data.name,
            position: data.position,
        });
    }
}
