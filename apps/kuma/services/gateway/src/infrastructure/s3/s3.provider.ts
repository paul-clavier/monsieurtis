import { RELEASE_STORAGE } from "@/domain/injection-tokens";
import type { ReleaseStorage } from "@/domain/release/release.storage";
import type { Provider } from "@nestjs/common";
import { S3ReleaseStorage } from "./release.storage";

export const ReleaseStorageProvider: Provider<ReleaseStorage> = {
    provide: RELEASE_STORAGE,
    useClass: S3ReleaseStorage,
};
