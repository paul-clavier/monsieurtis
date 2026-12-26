import { FetchDownloadLinkUseCase } from "@/domain/use-cases/query/fetch-download-link.use-case";
import { FetchLatestReleaseUseCase } from "@/domain/use-cases/query/fetch-latest-release.use-case";
import { UserGuard } from "@/presentation/auth/user.guard";
import { Controller, Get, Header, Param, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";

/** For Kuma, which updates itself, and for its installer. */
@Controller("releases")
export class ReleaseController {
    constructor(
        private readonly fetchLatest: FetchLatestReleaseUseCase,
        private readonly fetchLink: FetchDownloadLinkUseCase,
    ) {}

    /** Open to all: a version and checksums, no file. */
    @Get("/latest")
    @Header("Cache-Control", "no-store")
    async latest() {
        const { version, sha256 } = await this.fetchLatest.execute();
        return { version, sha256 };
    }

    @Get("/:version/:arch")
    @UseGuards(UserGuard)
    async download(
        @Param("version") version: string,
        @Param("arch") arch: string,
        @Res() response: Response,
    ) {
        const link = await this.fetchLink.execute({ version, arch });
        response.set("Cache-Control", "no-store").redirect(302, link);
    }
}
