import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import { SessionCopyNotFoundError } from "@/domain/session-copy/session-copy.error";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface ReadKeyProofPort {
    userId: string;
}

@Injectable()
export class ReadKeyProofUseCase implements UseCase<
    ReadKeyProofPort,
    Uint8Array
> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    async execute({ userId }: ReadKeyProofPort): Promise<Uint8Array> {
        const proof = await this.storage.readKeyProof(userId);
        if (!proof) throw new SessionCopyNotFoundError();
        return proof;
    }
}
