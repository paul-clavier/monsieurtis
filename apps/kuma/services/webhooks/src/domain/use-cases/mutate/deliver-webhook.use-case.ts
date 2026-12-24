import { KUMA_SERVER_CLIENT } from "@/domain/injection-tokens";
import type { KumaServerClient } from "@/domain/webhook/kuma-server.client";
import type {
    WebhookCall,
    WebhookDelivery,
    WebhookTarget,
} from "@/domain/webhook/webhook.entity";
import { parseWebhookToken } from "@/domain/webhook/webhook.entity";
import {
    WebhookNotFoundError,
    WebhookRefusedError,
} from "@/domain/webhook/webhook.error";
import type { OnApplicationShutdown } from "@nestjs/common";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { UseCase } from "../use-case";

export interface DeliverWebhookPort {
    token: string;
    contentType: string | undefined;
    body: Buffer;
}

export type DeliverWebhookResult = WebhookDelivery;

/** Callers often give up after 10 seconds; a sleeping server may need more. */
const ANSWER_WITHIN_MS = 8000;
const RETRY_AFTER_MS = [1000, 3000, 10_000, 30_000, 60_000];
/** Each one keeps its body in memory. */
const MAX_PENDING = 200;

@Injectable()
export class DeliverWebhookUseCase
    implements
        UseCase<DeliverWebhookPort, DeliverWebhookResult>,
        OnApplicationShutdown
{
    private readonly logger = new Logger(DeliverWebhookUseCase.name);
    private readonly pending = new Set<Promise<number | null>>();

    constructor(
        @Inject(KUMA_SERVER_CLIENT)
        private readonly server: KumaServerClient,
    ) {}

    async execute({
        token,
        contentType,
        body,
    }: DeliverWebhookPort): Promise<DeliverWebhookResult> {
        const target = parseWebhookToken(token);
        if (!target) throw new WebhookNotFoundError();
        if (this.pending.size >= MAX_PENDING) throw new WebhookRefusedError();

        const delivery = this.deliver(target, {
            id: randomUUID(),
            contentType,
            body,
        });
        this.pending.add(delivery);
        void delivery.finally(() => this.pending.delete(delivery));

        const timer = new AbortController();
        const status = await Promise.race([
            delivery,
            sleep(ANSWER_WITHIN_MS, null, { signal: timer.signal }).catch(
                () => null,
            ),
        ]);
        timer.abort();
        if (status === 404) throw new WebhookNotFoundError();
        if (status !== null && status >= 400) throw new WebhookRefusedError();
        return { status };
    }

    /** A restart waits for the calls it was trusted with. */
    async onApplicationShutdown() {
        await Promise.all(this.pending);
    }

    private async deliver(target: WebhookTarget, call: WebhookCall) {
        for (const wait of [0, ...RETRY_AFTER_MS]) {
            await sleep(wait);
            const status = await this.server.call(target, call);
            if (status !== null) return status;
        }
        // Never the token: whoever has it can call the webhook.
        this.logger.warn(`Call ${call.id} was given up`);
        return null;
    }
}
