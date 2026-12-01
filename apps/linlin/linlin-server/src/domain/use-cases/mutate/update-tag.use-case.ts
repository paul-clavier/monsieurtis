import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import {
    TagAlreadyExistsError,
    TagNotFoundError,
} from "@/domain/tag/tag.error";
import type { TagRepository } from "@/domain/tag/tag.repository";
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

/** Tags are a shared vocabulary: any signed-in user can tidy them up. */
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
        if (!(await this.tagRepository.findByName(name))) {
            throw new TagNotFoundError(name);
        }
        const renamed = data.name !== undefined && data.name !== name;
        if (renamed && (await this.tagRepository.findByName(data.name!))) {
            throw new TagAlreadyExistsError(data.name!);
        }
        return this.tagRepository.update(name, {
            name: renamed ? data.name : undefined,
            categoryName: data.categoryName,
        });
    }
}
