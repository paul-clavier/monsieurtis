import { AddKeyProofUseCase } from "@/domain/use-cases/mutate/add-key-proof.use-case";
import { AddSessionPartUseCase } from "@/domain/use-cases/mutate/add-session-part.use-case";
import { DeleteSessionCopiesUseCase } from "@/domain/use-cases/mutate/delete-session-copies.use-case";
import { DeleteSessionCopyUseCase } from "@/domain/use-cases/mutate/delete-session-copy.use-case";
import { SaveSessionDetailsUseCase } from "@/domain/use-cases/mutate/save-session-details.use-case";
import { FetchSessionCopiesUseCase } from "@/domain/use-cases/query/fetch-session-copies.use-case";
import { FetchSessionCopyUseCase } from "@/domain/use-cases/query/fetch-session-copy.use-case";
import { ReadKeyProofUseCase } from "@/domain/use-cases/query/read-key-proof.use-case";
import { ReadSessionCopyUseCase } from "@/domain/use-cases/query/read-session-copy.use-case";
import { UserGuard, UserId } from "@/presentation/auth/user.guard";
import {
    BadRequestException,
    Controller,
    Delete,
    Get,
    Headers,
    HttpCode,
    HttpStatus,
    Param,
    ParseIntPipe,
    Patch,
    Put,
    StreamableFile,
    UseGuards,
} from "@nestjs/common";
import { Bytes } from "./bytes.decorator";

/** Said by both sides, as in the tus protocol: where a part goes. */
const OFFSET = "upload-offset";

/** For the app: the sessions of who is signed in, encrypted by their Kuma. */
@Controller("sessions")
@UseGuards(UserGuard)
export class SessionCopyController {
    constructor(
        private readonly fetchCopies: FetchSessionCopiesUseCase,
        private readonly fetchCopy: FetchSessionCopyUseCase,
        private readonly readCopy: ReadSessionCopyUseCase,
        private readonly readProof: ReadKeyProofUseCase,
        private readonly addPart: AddSessionPartUseCase,
        private readonly saveDetails: SaveSessionDetailsUseCase,
        private readonly addProof: AddKeyProofUseCase,
        private readonly deleteCopy: DeleteSessionCopyUseCase,
        private readonly deleteCopies: DeleteSessionCopiesUseCase,
    ) {}

    @Get("/")
    async fetchAll(@UserId() userId: string) {
        const { hasKeyProof, sessions } = await this.fetchCopies.execute({
            userId,
        });
        return { hasKeyProof, sessions };
    }

    @Delete("/")
    @HttpCode(HttpStatus.NO_CONTENT)
    async deleteAll(@UserId() userId: string) {
        await this.deleteCopies.execute({ userId });
    }

    @Get("/key-proof")
    async fetchKeyProof(@UserId() userId: string) {
        return new StreamableFile(await this.readProof.execute({ userId }));
    }

    @Put("/key-proof")
    @HttpCode(HttpStatus.NO_CONTENT)
    async createKeyProof(
        @UserId() userId: string,
        @Bytes() content: Uint8Array,
    ) {
        await this.addProof.execute({ userId, content });
    }

    @Get("/:id")
    fetchOne(@UserId() userId: string, @Param("id") id: string) {
        return this.fetchCopy.execute({ userId, id });
    }

    /** Adds to the end. The offset is where the app believes it is. */
    @Patch("/:id")
    async append(
        @UserId() userId: string,
        @Param("id") id: string,
        @Headers(OFFSET) header: string | undefined,
        @Bytes() content: Uint8Array,
    ) {
        if (!/^\d{1,12}$/.test(header ?? ""))
            throw new BadRequestException("Say the offset");
        const offset = await this.addPart.execute({
            userId,
            id,
            offset: Number(header),
            content,
        });
        return { offset };
    }

    @Delete("/:id")
    @HttpCode(HttpStatus.NO_CONTENT)
    async deleteOne(@UserId() userId: string, @Param("id") id: string) {
        await this.deleteCopy.execute({ userId, id });
    }

    @Get("/:id/parts/:offset")
    async fetchPart(
        @UserId() userId: string,
        @Param("id") id: string,
        @Param("offset", ParseIntPipe) offset: number,
    ) {
        return new StreamableFile(
            await this.readCopy.execute({ userId, id, offset }),
        );
    }

    @Get("/:id/details")
    async fetchDetails(@UserId() userId: string, @Param("id") id: string) {
        return new StreamableFile(await this.readCopy.execute({ userId, id }));
    }

    @Put("/:id/details")
    async updateDetails(
        @UserId() userId: string,
        @Param("id") id: string,
        @Bytes() content: Uint8Array,
    ) {
        const tag = await this.saveDetails.execute({
            userId,
            id,
            content,
        });
        return { tag };
    }
}
