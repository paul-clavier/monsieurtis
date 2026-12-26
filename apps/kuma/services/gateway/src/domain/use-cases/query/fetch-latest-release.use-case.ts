import { RELEASE_STORAGE } from "@/domain/injection-tokens";
import type { Release } from "@/domain/release/release.entity";
import { ReleaseNotFoundError } from "@/domain/release/release.error";
import type { ReleaseStorage } from "@/domain/release/release.storage";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

@Injectable()
export class FetchLatestReleaseUseCase implements UseCase<void, Release> {
    constructor(
        @Inject(RELEASE_STORAGE)
        private readonly releases: ReleaseStorage,
    ) {}

    async execute(): Promise<Release> {
        const release = await this.releases.findLatest();
        if (!release) throw new ReleaseNotFoundError();
        return release;
    }
}
