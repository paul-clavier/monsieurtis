import { SIGN_IN_CLIENT } from "@/domain/injection-tokens";
import type { SignInClient } from "@/domain/release/sign-in.client";
import type { Provider } from "@nestjs/common";
import { OidcSignInClient } from "./sign-in.client";

export const SignInClientProvider: Provider<SignInClient> = {
    provide: SIGN_IN_CLIENT,
    useClass: OidcSignInClient,
};
