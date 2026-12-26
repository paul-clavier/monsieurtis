import type { ApiAnswer, AppApiClient } from "@/domain/app/app-api.client";
import type { App, OpenApiSpec } from "@/domain/app/app.entity";
import { AppUnavailableError } from "@/domain/app/app.error";
import type { ApiRequest } from "@/domain/tool/tool.entity";
import { Injectable } from "@nestjs/common";

const CALL_TIMEOUT_MS = 30_000;

@Injectable()
export class HttpAppApiClient implements AppApiClient {
    async fetchSpec(app: App, timeoutMs: number): Promise<OpenApiSpec> {
        const response = await this.send(app, "/api/openapi.json", {
            signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
            throw new AppUnavailableError(app, `HTTP ${response.status}`);
        }
        return (await response.json()) as OpenApiSpec;
    }

    async call(
        app: App,
        { method, path, body }: ApiRequest,
        accessToken: string,
    ): Promise<ApiAnswer> {
        const response = await this.send(app, path, {
            method,
            headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: "application/json",
                ...(body !== undefined && {
                    "Content-Type": "application/json",
                }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
        });
        return {
            status: response.status,
            body: await response.json().catch(() => null),
        };
    }

    private async send(
        app: App,
        path: string,
        init: RequestInit,
    ): Promise<Response> {
        try {
            // The token never follows a redirect.
            return await fetch(`${app.url}${path}`, {
                ...init,
                redirect: "error",
            });
        } catch (error) {
            throw new AppUnavailableError(
                app,
                error instanceof Error && error.name === "TimeoutError"
                    ? "it took too long"
                    : "it can't be reached",
            );
        }
    }
}
