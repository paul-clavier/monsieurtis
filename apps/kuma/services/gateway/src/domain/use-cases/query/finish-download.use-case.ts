import { RELEASE_STORAGE, SIGN_IN_CLIENT } from "@/domain/injection-tokens";
import type { Arch } from "@/domain/release/release.entity";
import {
    ReleaseNotFoundError,
    SignInRefusedError,
} from "@/domain/release/release.error";
import type { ReleaseStorage } from "@/domain/release/release.storage";
import type {
    PendingSignIn,
    SignInClient,
} from "@/domain/release/sign-in.client";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface FinishDownloadPort {
    code: string;
    state: string;
    pending: PendingSignIn;
    arch: Arch;
}

/** Back from the sign-in: a link to the last version, if it went well. */
@Injectable()
export class FinishDownloadUseCase implements UseCase<
    FinishDownloadPort,
    string
> {
    constructor(
        @Inject(SIGN_IN_CLIENT)
        private readonly signIn: SignInClient,
        @Inject(RELEASE_STORAGE)
        private readonly releases: ReleaseStorage,
    ) {}

    async execute(port: FinishDownloadPort): Promise<string> {
        const { code, state, pending, arch } = port;
        if (!code || state !== pending.state) throw new SignInRefusedError();
        await this.signIn.finish(code, pending.verifier);
        const release = await this.releases.findLatest();
        if (!release) throw new ReleaseNotFoundError();
        return this.releases.createLink(release.version, arch);
    }
}
