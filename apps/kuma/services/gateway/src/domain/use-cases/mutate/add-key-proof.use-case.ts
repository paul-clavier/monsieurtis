import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import { MAX_DETAILS_SIZE } from "@/domain/session-copy/session-copy.entity";
import {
    ContentSizeError,
    KeyProofExistsError,
} from "@/domain/session-copy/session-copy.error";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface AddKeyProofPort {
    userId: string;
    content: Uint8Array;
}

@Injectable()
export class AddKeyProofUseCase implements UseCase<AddKeyProofPort, void> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    async execute({ userId, content }: AddKeyProofPort): Promise<void> {
        if (content.length === 0 || content.length > MAX_DETAILS_SIZE)
            throw new ContentSizeError();
        if (!(await this.storage.addKeyProof(userId, content)))
            throw new KeyProofExistsError();
    }
}
