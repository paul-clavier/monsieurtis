import { Module } from "@nestjs/common";
import { ReleaseStorageProvider } from "./s3.provider";

@Module({
    providers: [ReleaseStorageProvider],
    exports: [ReleaseStorageProvider],
})
export class S3Module {}
