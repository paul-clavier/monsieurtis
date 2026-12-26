import { Module } from "@nestjs/common";
import { SignInClientProvider } from "./oidc.provider";

@Module({
    providers: [SignInClientProvider],
    exports: [SignInClientProvider],
})
export class OidcClientModule {}
