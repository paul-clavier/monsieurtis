import { DeliveryService } from "@/domain/delivery/delivery.service";
import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
import { parseServerToken } from "@/domain/delivery/kuma-server.entity";
import { KUMA_SERVER_CLIENT } from "@/domain/injection-tokens";
import type { WebhookDelivery } from "@/domain/webhook/webhook.entity";
import {
    WebhookNotFoundError,
    WebhookRefusedError,
} from "@/domain/webhook/webhook.error";
import { Inject, Injectable } from "@nestjs/common";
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

@Injectable()
export class DeliverWebhookUseCase implements UseCase<
    DeliverWebhookPort,
    DeliverWebhookResult
> {
    constructor(
        @Inject(KUMA_SERVER_CLIENT)
        private readonly client: KumaServerClient,
        private readonly deliveries: DeliveryService,
    ) {}

    async execute({
        token,
        contentType,
        body,
    }: DeliverWebhookPort): Promise<DeliverWebhookResult> {
        const server = parseServerToken(token);
        if (!server) throw new WebhookNotFoundError();
        if (this.deliveries.isFull) throw new WebhookRefusedError();

        const call = { id: randomUUID(), contentType, body };
        const timer = new AbortController();
        const status = await Promise.race([
            this.deliveries.deliver(call.id, () =>
                this.client.callWebhook(server, call),
            ),
            sleep(ANSWER_WITHIN_MS, null, { signal: timer.signal }).catch(
                () => null,
            ),
        ]);
        timer.abort();
        if (status === 404) throw new WebhookNotFoundError();
        if (status !== null && status >= 400) throw new WebhookRefusedError();
        return { status };
    }
}
