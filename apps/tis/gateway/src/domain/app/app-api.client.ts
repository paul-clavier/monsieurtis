import type { ApiRequest } from "../tool/tool.entity";
import type { App, OpenApiSpec } from "./app.entity";

export interface ApiAnswer {
    status: number;
    /** `null` when there is none, or when it isn't JSON. */
    body: unknown;
}

/** How the gateway reaches the apps. */
export interface AppApiClient {
    fetchSpec: (app: App, timeoutMs: number) => Promise<OpenApiSpec>;
    /** As the user behind `accessToken`: the app checks their rights. */
    call: (
        app: App,
        request: ApiRequest,
        accessToken: string,
    ) => Promise<ApiAnswer>;
}
