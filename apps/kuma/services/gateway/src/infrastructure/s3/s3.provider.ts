import {
    RELEASE_STORAGE,
    SESSION_COPY_STORAGE,
} from "@/domain/injection-tokens";
import type { ReleaseStorage } from "@/domain/release/release.storage";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import type { Provider } from "@nestjs/common";
import { S3ReleaseStorage } from "./release.storage";
import { S3SessionCopyStorage } from "./s3.client";

export const ReleaseStorageProvider: Provider<ReleaseStorage> = {
    provide: RELEASE_STORAGE,
    useClass: S3ReleaseStorage,
};

export const SessionCopyStorageProvider: Provider<SessionCopyStorage> = {
    provide: SESSION_COPY_STORAGE,
    useClass: S3SessionCopyStorage,
};
