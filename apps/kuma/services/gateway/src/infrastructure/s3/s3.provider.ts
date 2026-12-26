import { SESSION_COPY_STORAGE } from "@/domain/injection-tokens";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import type { Provider } from "@nestjs/common";
import { S3SessionCopyStorage } from "./s3.client";

export const SessionCopyStorageProvider: Provider<SessionCopyStorage> = {
    provide: SESSION_COPY_STORAGE,
    useClass: S3SessionCopyStorage,
};
