import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import type { SessionCopy } from "@/domain/session-copy/session-copy.entity";
import { isUuid } from "@/domain/session-copy/session-copy.entity";
import { SessionCopyNotFoundError } from "@/domain/session-copy/session-copy.error";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface FetchSessionCopyPort {
    userId: string;
    id: string;
}

@Injectable()
export class FetchSessionCopyUseCase implements UseCase<
    FetchSessionCopyPort,
    SessionCopy
> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    async execute({ userId, id }: FetchSessionCopyPort): Promise<SessionCopy> {
        const copy = isUuid(id) ? await this.storage.findOne(userId, id) : null;
        if (!copy) throw new SessionCopyNotFoundError();
        return copy;
    }
}
