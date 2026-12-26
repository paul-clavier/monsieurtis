import type { Viewer } from "@/domain/auth/viewer";
import { MAX_PHOTO_BYTES } from "@/domain/setup-photo/setup-photo.error";
import { AddSetupPhotoFromUrlUseCase } from "@/domain/use-cases/mutate/add-setup-photo-from-url.use-case";
import { DeleteSetupPhotoUseCase } from "@/domain/use-cases/mutate/delete-setup-photo.use-case";
import { UploadSetupPhotoUseCase } from "@/domain/use-cases/mutate/upload-setup-photo.use-case";
import { FetchSetupPhotoFileUseCase } from "@/domain/use-cases/query/fetch-setup-photo-file.use-case";
import { Permission } from "@/presentation/auth/permission.decorator";
import { CurrentViewer } from "@/presentation/auth/viewer.decorator";
import { Operation } from "@/presentation/openapi/operation.decorator";
import {
    SetupPhotoFromUrl,
    type SetupPhotoFromUrlDTO,
} from "@monsieurtis/linlin-interfaces/dto/setup-photo.dto";
import {
    BadRequestException,
    Body,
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
import { ZodValidationPipe } from "nestjs-zod";

const SETUP_ID = { setupId: { description: "Id of the setup." } };
const PHOTO_ID = { id: { description: "Id of the photo." } };

@Controller()
export class SetupPhotoController {
    constructor(
        private readonly uploadSetupPhotoUseCase: UploadSetupPhotoUseCase,
        private readonly addSetupPhotoFromUrlUseCase: AddSetupPhotoFromUrlUseCase,
        private readonly deleteSetupPhotoUseCase: DeleteSetupPhotoUseCase,
        private readonly fetchSetupPhotoFileUseCase: FetchSetupPhotoFileUseCase,
    ) {}

    @Post("setups/:setupId/photos")
    @Permission("linlin:write")
    @Operation({
        group: "photos",
        name: "upload",
        summary: "Add a photo to one of your setups",
        params: SETUP_ID,
        body: {
            file: "file",
            description: "JPEG, PNG, WebP, GIF or AVIF, 10 MB at most.",
        },
        response: { schema: "SetupPhoto", status: 201 },
        errors: [403, 404, 422],
    })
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

    @Post("setups/:setupId/photos/from-url")
    @Permission("linlin:write")
    @Operation({
        group: "photos",
        name: "add_from_url",
        summary: "Add a photo from the web to one of your setups",
        description: "Linlin downloads the photo and keeps its own copy.",
        params: SETUP_ID,
        body: "SetupPhotoFromUrl",
        response: { schema: "SetupPhoto", status: 201 },
        errors: [403, 404, 422],
    })
    addFromUrl(
        @CurrentViewer() viewer: Viewer,
        @Param("setupId", ParseUUIDPipe) setupId: string,
        @Body(new ZodValidationPipe(SetupPhotoFromUrl))
        body: SetupPhotoFromUrlDTO,
    ) {
        return this.addSetupPhotoFromUrlUseCase.execute({
            viewer,
            setupId,
            url: body.url,
        });
    }

    @Get("photos/:id/file")
    @Permission("linlin:read")
    @Operation({
        group: "photos",
        name: "download",
        summary: "Download a photo",
        params: PHOTO_ID,
        response: { binary: "image/*", description: "The photo." },
        errors: [404],
    })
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
    @Permission("linlin:write")
    @Operation({
        group: "photos",
        name: "delete",
        mcp: false,
        summary: "Delete a photo of one of your setups",
        params: PHOTO_ID,
        response: { schema: "Id" },
        errors: [403, 404],
    })
    async delete(
        @CurrentViewer() viewer: Viewer,
        @Param("id", ParseUUIDPipe) id: string,
    ) {
        return {
            id: await this.deleteSetupPhotoUseCase.execute({ viewer, id }),
        };
    }
}
