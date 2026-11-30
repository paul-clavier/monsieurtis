import type { Viewer } from "@/domain/auth/viewer";
import { MAX_PHOTO_BYTES } from "@/domain/setup-photo/setup-photo.error";
import { DeleteSetupPhotoUseCase } from "@/domain/use-cases/mutate/delete-setup-photo.use-case";
import { UploadSetupPhotoUseCase } from "@/domain/use-cases/mutate/upload-setup-photo.use-case";
import { FetchSetupPhotoFileUseCase } from "@/domain/use-cases/query/fetch-setup-photo-file.use-case";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import { RequireAuth } from "@monsieurtis/ory-nest";
import {
    BadRequestException,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Res,
    StreamableFile,
    UploadedFile,
    UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";

@Controller()
export class SetupPhotoController {
    constructor(
        private readonly uploadSetupPhotoUseCase: UploadSetupPhotoUseCase,
        private readonly deleteSetupPhotoUseCase: DeleteSetupPhotoUseCase,
        private readonly fetchSetupPhotoFileUseCase: FetchSetupPhotoFileUseCase,
    ) {}

    @Post("setups/:setupId/photos")
    @RequireAuth()
    @UseInterceptors(
        FileInterceptor("file", { limits: { fileSize: MAX_PHOTO_BYTES } }),
    )
    upload(
        @CurrentViewer() viewer: Viewer,
        @Param("setupId", ParseUUIDPipe) setupId: string,
        @UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined,
    ) {
        if (!file)
            throw new BadRequestException('Missing multipart field "file"');
        return this.uploadSetupPhotoUseCase.execute({
            viewer,
            setupId,
            content: file.buffer,
            contentType: file.mimetype,
        });
    }

    @Get("photos/:id/file")
    async file(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
        @Res({ passthrough: true }) response: Response,
    ) {
        const photo = await this.fetchSetupPhotoFileUseCase.execute({
            viewer,
            id,
        });
        // A setup can go private later: keep shared-cache lifetime short, and
        // never let a shared cache store a private photo.
        response.setHeader(
            "Cache-Control",
            photo.isPublic ? "public, max-age=3600" : "private, max-age=3600",
        );
        response.setHeader("Vary", "Authorization");
        return new StreamableFile(photo.content, { type: photo.contentType });
    }

    @Delete("photos/:id")
    @RequireAuth()
    async delete(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        return {
            id: await this.deleteSetupPhotoUseCase.execute({ viewer, id }),
        };
    }
}
