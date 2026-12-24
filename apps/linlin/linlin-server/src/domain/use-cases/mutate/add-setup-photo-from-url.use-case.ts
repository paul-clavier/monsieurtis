import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import {
    IMAGE_DOWNLOAD_CLIENT,
    SETUP_REPOSITORY,
} from "@/domain/injection-tokens";
import type { ImageDownloadClient } from "@/domain/setup-photo/image-download.client";
import { MAX_PHOTO_BYTES } from "@/domain/setup-photo/setup-photo.error";
import { assertCanEdit } from "@/domain/setup/setup.access";
import { SetupNotFoundError } from "@/domain/setup/setup.error";
import type { SetupRepository } from "@/domain/setup/setup.repository";
import { Inject, Injectable } from "@nestjs/common";
import { UseCase } from "../use-case";
import {
    UploadSetupPhotoUseCase,
    type UploadSetupPhotoResult,
} from "./upload-setup-photo.use-case";

export interface AddSetupPhotoFromUrlPort {
    viewer: Viewer;
    setupId: string;
    /** A public https image. */
    url: string;
}

export type AddSetupPhotoFromUrlResult = UploadSetupPhotoResult;

/**
 * Downloads a photo from the web and adds it to a setup the viewer can edit.
 * Edit rights are checked before anything is downloaded.
 */
@Injectable()
export class AddSetupPhotoFromUrlUseCase implements UseCase<
    AddSetupPhotoFromUrlPort,
    AddSetupPhotoFromUrlResult
> {
    constructor(
        @Inject(SETUP_REPOSITORY)
        private readonly setupRepository: SetupRepository,
        @Inject(IMAGE_DOWNLOAD_CLIENT)
        private readonly imageDownload: ImageDownloadClient,
        private readonly uploadSetupPhoto: UploadSetupPhotoUseCase,
    ) {}

    async execute(
        port: AddSetupPhotoFromUrlPort,
    ): Promise<AddSetupPhotoFromUrlResult> {
        assertSignedIn(port.viewer);
        const setup = await this.setupRepository.getOne(port.setupId);
        if (!setup) throw new SetupNotFoundError({ id: port.setupId });
        assertCanEdit(port.viewer, setup);

        const image = await this.imageDownload.download(
            port.url,
            MAX_PHOTO_BYTES,
        );
        return this.uploadSetupPhoto.execute({
            viewer: port.viewer,
            setupId: setup.id,
            ...image,
        });
    }
}
