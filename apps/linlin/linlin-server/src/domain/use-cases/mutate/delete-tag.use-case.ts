import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import { TAG_REPOSITORY } from "@/domain/injection-tokens";
import { TagNotFoundError } from "@/domain/tag/tag.error";
import type { TagRepository } from "@/domain/tag/tag.repository";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface DeleteTagPort {
    viewer: Viewer;
    name: string;
}

/** Removes the tag everywhere it is used. For admins: see the controller. */
@Injectable()
export class DeleteTagUseCase implements UseCase<DeleteTagPort, void> {
    constructor(
        @Inject(TAG_REPOSITORY)
        private readonly tagRepository: TagRepository,
    ) {}

    async execute({ viewer, name }: DeleteTagPort): Promise<void> {
        assertSignedIn(viewer);
        if (!(await this.tagRepository.findByName(name))) {
            throw new TagNotFoundError(name);
        }
        await this.tagRepository.delete(name);
    }
}
