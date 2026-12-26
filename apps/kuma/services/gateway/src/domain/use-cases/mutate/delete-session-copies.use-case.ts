import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface DeleteSessionCopiesPort {
    userId: string;
}

@Injectable()
export class DeleteSessionCopiesUseCase implements UseCase<
    DeleteSessionCopiesPort,
    void
> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    execute({ userId }: DeleteSessionCopiesPort): Promise<void> {
        return this.storage.deleteByUser(userId);
    }
}
