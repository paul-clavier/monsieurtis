import { Module } from "@nestjs/common";
import {
    ReleaseStorageProvider,
    SessionCopyStorageProvider,
} from "./s3.provider";

@Module({
    providers: [ReleaseStorageProvider, SessionCopyStorageProvider],
    exports: [ReleaseStorageProvider, SessionCopyStorageProvider],
})
export class S3Module {}
