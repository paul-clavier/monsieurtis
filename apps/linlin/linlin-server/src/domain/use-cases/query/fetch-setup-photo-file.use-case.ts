import type { Viewer } from "@/domain/auth/viewer";
import {
    PHOTO_STORAGE,
    SETUP_PHOTO_REPOSITORY,
    SETUP_REPOSITORY,
} from "@/domain/injection-tokens";
import type {
    PhotoStorage,
    StoredPhoto,
} from "@/domain/setup-photo/photo-storage.client";
import { SetupPhotoNotFoundError } from "@/domain/setup-photo/setup-photo.error";
import type { SetupPhotoRepository } from "@/domain/setup-photo/setup-photo.repository";
import { canView } from "@/domain/setup/setup.access";
import type { SetupRepository } from "@/domain/setup/setup.repository";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";

export interface FetchSetupPhotoFilePort {
    viewer: Viewer;
    id: string;
}

/** `isPublic` drives caching: only public photos may sit in shared caches. */
export type FetchSetupPhotoFileResult = StoredPhoto & { isPublic: boolean };

@Injectable()
export class FetchSetupPhotoFileUseCase implements UseCase<
    FetchSetupPhotoFilePort,
    FetchSetupPhotoFileResult
> {
    constructor(
        @Inject(SETUP_PHOTO_REPOSITORY)
        private readonly setupPhotoRepository: SetupPhotoRepository,
        @Inject(SETUP_REPOSITORY)
        private readonly setupRepository: SetupRepository,
        @Inject(PHOTO_STORAGE)
        private readonly photoStorage: PhotoStorage,
    ) {}

    async execute(
        port: FetchSetupPhotoFilePort,
    ): Promise<FetchSetupPhotoFileResult> {
        const photo = await this.setupPhotoRepository.getOne(port.id);
        if (!photo) throw new SetupPhotoNotFoundError({ id: port.id });
        // Photos inherit their setup's visibility.
        const setup = await this.setupRepository.getOne(photo.setupId);
        if (!setup || !canView(port.viewer, setup)) {
            throw new SetupPhotoNotFoundError({ id: port.id });
        }
        const stored = await this.photoStorage.get(photo.key);
        if (!stored) throw new SetupPhotoNotFoundError({ id: port.id });
        return { ...stored, isPublic: setup.isPublic };
    }
}
