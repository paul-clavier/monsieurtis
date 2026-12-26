import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import {
    isUuid,
    MAX_DETAILS_SIZE,
} from "@/domain/session-copy/session-copy.entity";
import {
    ContentSizeError,
    SessionCopyDeletedError,
    SessionCopyNotFoundError,
} from "@/domain/session-copy/session-copy.error";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface SaveSessionDetailsPort {
    userId: string;
    id: string;
    content: Uint8Array;
}

/** The title and the rest of what the list shows: they can change. */
@Injectable()
export class SaveSessionDetailsUseCase implements UseCase<
    SaveSessionDetailsPort,
    string
> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    async execute({
        userId,
        id,
        content,
    }: SaveSessionDetailsPort): Promise<string> {
        if (content.length === 0 || content.length > MAX_DETAILS_SIZE)
            throw new ContentSizeError();
        // Those of a session that has nothing yet would be of no use.
        const known = isUuid(id)
            ? await this.storage.findOne(userId, id)
            : null;
        if (!known) throw new SessionCopyNotFoundError();
        if (known.deleted) throw new SessionCopyDeletedError();
        return this.storage.saveDetails(userId, id, content);
    }
}
