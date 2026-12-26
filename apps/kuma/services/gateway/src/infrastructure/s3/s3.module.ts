import { Module } from "@nestjs/common";
import { SessionCopyStorageProvider } from "./s3.provider";

@Module({
    providers: [SessionCopyStorageProvider],
    exports: [SessionCopyStorageProvider],
})
export class S3Module {}
