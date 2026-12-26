import { OidcClientModule } from "@/infrastructure/oidc/oidc.module";
import { S3Module } from "@/infrastructure/s3/s3.module";
import { Module } from "@nestjs/common";
import { FetchDownloadLinkUseCase } from "../use-cases/query/fetch-download-link.use-case";
import { FetchLatestReleaseUseCase } from "../use-cases/query/fetch-latest-release.use-case";
import { FinishDownloadUseCase } from "../use-cases/query/finish-download.use-case";
import { StartDownloadUseCase } from "../use-cases/query/start-download.use-case";

const USE_CASES = [
    FetchDownloadLinkUseCase,
    FetchLatestReleaseUseCase,
    FinishDownloadUseCase,
    StartDownloadUseCase,
];

@Module({
    providers: [...USE_CASES],
    imports: [S3Module, OidcClientModule],
    exports: [...USE_CASES],
})
export class ReleaseDomainModule {}
