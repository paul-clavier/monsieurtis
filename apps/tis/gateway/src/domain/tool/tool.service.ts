import { APP_API_CLIENT, APPS } from "@/domain/injection-tokens";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { AppApiClient } from "../app/app-api.client";
import type { App } from "../app/app.entity";
import { buildTools } from "./openapi-tools";
import type { Tool } from "./tool.entity";

export interface AppTools {
    app: App;
    tools: Tool[];
    instructions: string | null;
}

/** An app that was just deployed has its new tools here within a minute. */
const FRESH_MS = 60_000;
/** Long enough for an app that has to start. */
const FIRST_TIMEOUT_MS = 20_000;
const REFRESH_TIMEOUT_MS = 5_000;

/**
 * The tools of each app, from the spec that the app serves. Read again when a
 * call finds them too old: nothing runs between two calls.
 */
@Injectable()
export class ToolService {
    private readonly logger = new Logger(ToolService.name);
    private readonly known = new Map<string, { at: number; value: AppTools }>();
    private readonly loading = new Map<string, Promise<AppTools | null>>();

    constructor(
        @Inject(APPS) private readonly apps: readonly App[],
        @Inject(APP_API_CLIENT) private readonly api: AppApiClient,
    ) {}

    /** Without the apps that can't be read: the others still work. */
    async getAll(): Promise<AppTools[]> {
        const all = await Promise.all(this.apps.map((app) => this.get(app)));
        return all.filter((tools) => tools !== null);
    }

    private get(app: App): Promise<AppTools | null> {
        const known = this.known.get(app.id);
        if (known && Date.now() - known.at < FRESH_MS) {
            return Promise.resolve(known.value);
        }
        // One read for all the calls that wait for it.
        const loading =
            this.loading.get(app.id) ??
            this.load(app).finally(() => this.loading.delete(app.id));
        this.loading.set(app.id, loading);
        return loading;
    }

    private async load(app: App): Promise<AppTools | null> {
        const known = this.known.get(app.id);
        try {
            const spec = await this.api.fetchSpec(
                app,
                known ? REFRESH_TIMEOUT_MS : FIRST_TIMEOUT_MS,
            );
            const value: AppTools = {
                app,
                tools: buildTools(app, spec),
                instructions: spec["x-mcp-instructions"] ?? null,
            };
            this.known.set(app.id, { at: Date.now(), value });
            return value;
        } catch (error) {
            this.logger.error(
                `Can't read the spec of ${app.id}: ${String(error)}`,
            );
            return known?.value ?? null;
        }
    }
}
