import { SIGN_IN_CLIENT } from "@/domain/injection-tokens";
import type {
    PendingSignIn,
    SignInClient,
} from "@/domain/release/sign-in.client";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface StartDownloadResult {
    /** Where the browser signs in. */
    url: string;
    pending: PendingSignIn;
}

@Injectable()
export class StartDownloadUseCase implements UseCase<
    void,
    StartDownloadResult
> {
    constructor(
        @Inject(SIGN_IN_CLIENT)
        private readonly signIn: SignInClient,
    ) {}

    execute(): Promise<StartDownloadResult> {
        return Promise.resolve(this.signIn.start());
    }
}
