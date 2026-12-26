import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import type { UserCopies } from "@/domain/session-copy/session-copy.entity";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface FetchSessionCopiesPort {
    userId: string;
}

@Injectable()
export class FetchSessionCopiesUseCase implements UseCase<
    FetchSessionCopiesPort,
    UserCopies
> {
    constructor(
        @Inject(SESSION_COPY_STORAGE)
        private readonly storage: SessionCopyStorage,
    ) {}

    execute({ userId }: FetchSessionCopiesPort): Promise<UserCopies> {
        return this.storage.findByUser(userId);
    }
}
