import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import {
    isUuid,
    MAX_PART_SIZE,
    MAX_TOTAL_SIZE,
} from "@/domain/session-copy/session-copy.entity";
import {
    ContentSizeError,
    SessionCopyDeletedError,
    SessionCopyNotFoundError,
    StorageFullError,
    WrongOffsetError,
} from "@/domain/session-copy/session-copy.error";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface AddSessionPartPort {
    userId: string;
    id: string;
    offset: number;
    content: Uint8Array;
}

/** What was said since the last upload goes to the end of the session. */
@Injectable()
export class AddSessionPartUseCase implements UseCase<
    AddSessionPartPort,
    number
> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    /** Gives where the next part goes. */
    async execute({
        userId,
        id,
        offset,
        content,
    }: AddSessionPartPort): Promise<number> {
        if (!isUuid(id)) throw new SessionCopyNotFoundError();
        if (content.length === 0 || content.length > MAX_PART_SIZE)
            throw new ContentSizeError();
        const { sessions, size } = await this.storage.findByUser(userId);
        const known = sessions.find((s) => s.id === id);
        if (known?.deleted) throw new SessionCopyDeletedError();
        if (offset !== (known?.offset ?? 0)) throw new WrongOffsetError();
        if (size + content.length > MAX_TOTAL_SIZE)
            throw new StorageFullError();
        // Two computers may be here at once: the storage takes the first.
        if (!(await this.storage.addPart(userId, id, offset, content)))
            throw new WrongOffsetError();
        return offset + content.length;
    }
}
