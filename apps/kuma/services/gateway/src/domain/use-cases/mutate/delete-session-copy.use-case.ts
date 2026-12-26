import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import { isUuid } from "@/domain/session-copy/session-copy.entity";
import { SessionCopyNotFoundError } from "@/domain/session-copy/session-copy.error";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface DeleteSessionCopyPort {
    userId: string;
    id: string;
}

@Injectable()
export class DeleteSessionCopyUseCase implements UseCase<
    DeleteSessionCopyPort,
    void
> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    async execute({ userId, id }: DeleteSessionCopyPort): Promise<void> {
        const known = isUuid(id)
            ? await this.storage.findOne(userId, id)
            : null;
        if (!known) throw new SessionCopyNotFoundError();
        await this.storage.delete(userId, id);
    }
}
