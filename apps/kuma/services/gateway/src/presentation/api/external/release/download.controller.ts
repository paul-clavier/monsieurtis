import { isArch } from "@/domain/release/release.entity";
import { ReleaseNotFoundError } from "@/domain/release/release.error";
import { FinishDownloadUseCase } from "@/domain/use-cases/query/finish-download.use-case";
import { StartDownloadUseCase } from "@/domain/use-cases/query/start-download.use-case";
import {
    PENDING_COOKIE,
    readPending,
    writePending,
} from "@/presentation/api/common/release/pending-download";
import {
    Controller,
    Get,
    Headers,
    Logger,
    Param,
    Query,
    Res,
} from "@nestjs/common";
import type { CookieOptions, Response } from "express";

const COOKIE: CookieOptions = {
    path: "/",
    secure: true,
    httpOnly: true,
    // Not `strict`: the browser comes back from the sign-in, on another host.
    sameSite: "lax",
};
const SIGN_IN_MS = 15 * 60_000;
/** The message of the page, under this name. */
const FAILED = "/#download-failed";

/** The buttons of the page: a sign-in, then the file. */
@Controller("download")
export class DownloadController {
    private readonly logger = new Logger(DownloadController.name);

    constructor(
        private readonly startDownload: StartDownloadUseCase,
        private readonly finishDownload: FinishDownloadUseCase,
    ) {}

    @Get("/callback")
    async callback(
        @Query("code") code: unknown,
        @Query("state") state: unknown,
        @Headers("cookie") cookies: string | undefined,
        @Res() response: Response,
    ) {
        response.set("Cache-Control", "no-store");
        response.clearCookie(PENDING_COOKIE, COOKIE);
        const pending = readPending(cookies);
        try {
            if (
                !pending ||
                typeof code !== "string" ||
                typeof state !== "string"
            )
                throw new Error("The sign-in wasn't started here");
            const { arch } = pending;
            response.redirect(
                302,
                await this.finishDownload.execute({
                    code,
                    state,
                    pending,
                    arch,
                }),
            );
        } catch (error) {
            // Someone is looking at a page: not the JSON of the other calls.
            this.logger.warn(`Download refused: ${(error as Error).message}`);
            response.redirect(302, FAILED);
        }
    }

    @Get("/:arch")
    async start(@Param("arch") arch: string, @Res() response: Response) {
        if (!isArch(arch)) throw new ReleaseNotFoundError();
        const { url, pending } = await this.startDownload.execute();
        response
            .set("Cache-Control", "no-store")
            .cookie(PENDING_COOKIE, writePending({ ...pending, arch }), {
                ...COOKIE,
                maxAge: SIGN_IN_MS,
            })
            .redirect(302, url);
    }
}
