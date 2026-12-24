import type { Trigger, TriggerInput } from "#shared/types";
import { Cron } from "croner";
import { randomBytes } from "node:crypto";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { createServer } from "node:http";
import { readBody } from "./bridge";
import type { Store, StoredTrigger } from "./store";

export const WEBHOOK_PORT = 47615;
const MAX_PAYLOAD = 256 * 1024;
const TICK_MS = 15_000;

/** The next time of a schedule, or an error the user can read. */
export const nextRun = (cron: string, after = new Date()): number => {
    let next: Date | null;
    try {
        next = new Cron(cron).nextRun(after);
    } catch {
        throw new Error("Invalid schedule");
    }
    if (!next) throw new Error("This schedule never runs");
    return next.getTime();
};

export class Triggers {
    webhookError: string | null = null;
    private server: Server | null = null;
    private timer: NodeJS.Timeout | null = null;

    constructor(
        private readonly store: Store,
        private readonly port: number,
        private readonly start: (
            trigger: StoredTrigger,
            prompt: string,
        ) => string,
        private readonly isRunning: (triggerId: string) => boolean,
        private readonly changed: () => void,
        /** Where webhooks are called. */
        private readonly url = `http://127.0.0.1:${port}`,
    ) {}

    /** Runs the routines from now on. */
    watch() {
        if (this.timer) return;
        this.timer = setInterval(() => this.tick(), TICK_MS);
        this.tick();
    }

    async listen() {
        if (this.timer) return;
        this.watch();
        const server = createServer((request, response) =>
            this.answer(request, response),
        );
        await new Promise<void>((resolve) => {
            server.once("error", (error) => {
                this.webhookError = error.message;
                resolve();
            });
            server.listen(this.port, "127.0.0.1", resolve);
        });
        this.server = server;
    }

    /** Answers a call to a webhook. */
    answer(request: IncomingMessage, response: ServerResponse) {
        const reply = (status: number, body: object) => {
            response.writeHead(status, {
                "Content-Type": "application/json",
            });
            response.end(JSON.stringify(body));
        };
        const secret = /^\/hooks\/([\w-]+)$/.exec(request.url ?? "")?.[1];
        const trigger = this.store
            .triggers()
            .find(
                (t) => t.kind === "webhook" && t.enabled && t.secret === secret,
            );
        if (!secret || !trigger) return reply(404, { error: "Not found" });
        if (request.method !== "POST") return reply(405, { error: "Use POST" });
        readBody(request, MAX_PAYLOAD).then(
            (body) =>
                reply(202, {
                    session: this.fire(trigger, body.toString("utf8")),
                }),
            () => reply(413, { error: "Too large" }),
        );
    }

    close() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.server?.close();
        this.server?.closeAllConnections();
        this.server = null;
    }

    list(): Trigger[] {
        return this.store.triggers().map(({ secret, ...trigger }) => ({
            ...trigger,
            url: secret ? `${this.url}/hooks/${secret}` : null,
        }));
    }

    save({ id, ...input }: TriggerInput): string {
        const routine = input.kind === "routine";
        if (routine && !input.cron) throw new Error("Choose a schedule");
        const change = {
            ...input,
            cron: routine ? input.cron : null,
            nextRunAt: routine && input.enabled ? nextRun(input.cron!) : null,
        };
        if (id) this.store.updateTrigger(id, change);
        const saved =
            id ??
            this.store.addTrigger({
                ...change,
                lastRunAt: null,
                secret: routine ? null : randomBytes(24).toString("base64url"),
            });
        this.changed();
        return saved;
    }

    run(id: string): string {
        const trigger = this.store.triggers().find((t) => t.id === id);
        if (!trigger) throw new Error("This trigger was deleted");
        return this.fire(trigger, null);
    }

    /**
     * Runs what is due. The next time is stored, so a routine missed while the
     * app was closed or the computer asleep runs once, however many it missed.
     */
    tick(now = Date.now()) {
        for (const trigger of this.store.triggers()) {
            if (!trigger.enabled || !trigger.cron || !trigger.nextRunAt)
                continue;
            if (trigger.nextRunAt > now) continue;
            // First, so that a failure can't run it again at every tick.
            this.store.updateTrigger(trigger.id, {
                nextRunAt: nextRun(trigger.cron, new Date(now)),
            });
            if (this.isRunning(trigger.id)) this.changed();
            else this.fire(trigger, null);
        }
    }

    private fire(trigger: StoredTrigger, payload: string | null): string {
        this.store.updateTrigger(trigger.id, { lastRunAt: Date.now() });
        const prompt =
            payload === null
                ? trigger.prompt
                : `${trigger.prompt}\n\n<webhook_payload>\n${payload}\n</webhook_payload>`;
        const session = this.start(trigger, prompt);
        this.changed();
        return session;
    }
}
