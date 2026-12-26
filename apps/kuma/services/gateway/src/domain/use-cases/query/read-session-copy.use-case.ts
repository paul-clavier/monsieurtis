import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import { isUuid } from "@/domain/session-copy/session-copy.entity";
import { SessionCopyNotFoundError } from "@/domain/session-copy/session-copy.error";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface ReadSessionCopyPort {
    userId: string;
    id: string;
    /** The part that starts there. Without it: the details. */
    offset?: number;
}

@Injectable()
export class ReadSessionCopyUseCase implements UseCase<
    ReadSessionCopyPort,
    Uint8Array
> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    async execute({
        userId,
        id,
        offset,
    }: ReadSessionCopyPort): Promise<Uint8Array> {
        if (!isUuid(id)) throw new SessionCopyNotFoundError();
        const content =
            offset === undefined
                ? await this.storage.readDetails(userId, id)
                : await this.storage.readPart(userId, id, offset);
        if (!content) throw new SessionCopyNotFoundError();
        return content;
    }
}
