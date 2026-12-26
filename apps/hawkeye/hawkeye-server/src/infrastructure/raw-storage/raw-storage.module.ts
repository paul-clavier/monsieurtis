import { RAW_FOLDER, S3_BUCKET } from "@/app.constants";
import { RAW_STORAGE } from "@/domain/injection-tokens";
import type { RawStorage } from "@/domain/source/raw-storage.client";
import { Module, type Provider } from "@nestjs/common";
import { FolderRawStorage } from "./folder.client";
import { S3RawStorage } from "./s3.client";

const RawStorageProvider: Provider<RawStorage> = {
    provide: RAW_STORAGE,
    useFactory: () =>
        S3_BUCKET
            ? new S3RawStorage(S3_BUCKET)
            : new FolderRawStorage(RAW_FOLDER),
};

@Module({ providers: [RawStorageProvider], exports: [RawStorageProvider] })
export class RawStorageModule {}
