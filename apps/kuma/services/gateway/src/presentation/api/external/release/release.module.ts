import { ReleaseDomainModule } from "@/domain/release/release.module";
import { Module } from "@nestjs/common";
import { DownloadController } from "./download.controller";
import { ReleaseController } from "./release.controller";

@Module({
    imports: [ReleaseDomainModule],
    controllers: [ReleaseController, DownloadController],
})
export class ReleaseExternalModule {}
