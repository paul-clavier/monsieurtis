import { RELEASE_STORAGE } from "@/domain/injection-tokens";
import { isArch, isVersion } from "@/domain/release/release.entity";
import { ReleaseNotFoundError } from "@/domain/release/release.error";
import type { ReleaseStorage } from "@/domain/release/release.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface FetchDownloadLinkPort {
    version: string;
    arch: string;
}

/** For someone who signed in: that is for the caller to check. */
@Injectable()
export class FetchDownloadLinkUseCase implements UseCase<
    FetchDownloadLinkPort,
    string
> {
    constructor(
        @Inject(RELEASE_STORAGE)
        private readonly releases: ReleaseStorage,
    ) {}

    async execute({ version, arch }: FetchDownloadLinkPort): Promise<string> {
        // They end up in the name of a file.
        if (!isVersion(version) || !isArch(arch))
            throw new ReleaseNotFoundError();
        return this.releases.createLink(version, arch);
    }
}
