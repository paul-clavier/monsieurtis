import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import {
    TagAlreadyExistsError,
    TagNotFoundError,
} from "@/domain/tag/tag.error";
import type { TagRepository } from "@/domain/tag/tag.repository";
import {
    Tag,
    TagCreate,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface CreateTagPort {
    viewer: Viewer;
    tag: TagCreate;
}
export type CreateTagResult = Tag;

/** Tags are a shared vocabulary: any signed-in user can add one. */
@Injectable()
export class CreateTagUseCase implements UseCase<
    CreateTagPort,
    CreateTagResult
> {
    constructor(
        @Inject(TAG_REPOSITORY)
        private readonly tagRepository: TagRepository,
    ) {}

    async execute({ viewer, tag }: CreateTagPort): Promise<CreateTagResult> {
        assertSignedIn(viewer);
        if (await this.tagRepository.findByName(tag.name)) {
            throw new TagAlreadyExistsError(tag.name);
        }
        if (
            tag.parentName !== null &&
            !(await this.tagRepository.findByName(tag.parentName))
        ) {
            throw new TagNotFoundError(tag.parentName);
        }
        return this.tagRepository.create({
            name: tag.name,
            parentName: tag.parentName,
            groupName: tag.groupName,
        });
    }
}
