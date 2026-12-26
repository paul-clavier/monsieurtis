import type { AppApiClient } from "@/domain/app/app-api.client";
import { APP_API_CLIENT } from "@/domain/injection-tokens";
import { Module, type Provider } from "@nestjs/common";
import { HttpAppApiClient } from "./app-api.client";

const AppApiClientProvider: Provider<AppApiClient> = {
    provide: APP_API_CLIENT,
    useClass: HttpAppApiClient,
};

@Module({
    providers: [AppApiClientProvider],
    exports: [AppApiClientProvider],
})
export class AppApiModule {}
