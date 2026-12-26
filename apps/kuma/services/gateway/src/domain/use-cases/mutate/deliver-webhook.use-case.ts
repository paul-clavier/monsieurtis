import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
import { parseServerToken } from "@/domain/delivery/kuma-server.entity";
import {
    KUMA_SERVER_CLIENT,
    SERVER_REPOSITORY,
    TASK_QUEUE_CLIENT,
} from "@/domain/injection-tokens";
import type { ServerRepository } from "@/domain/server/server.repository";
import type { TaskQueueClient } from "@/domain/task/task-queue.client";
import type { WebhookDelivery } from "@/domain/webhook/webhook.entity";
import {
    WebhookNotFoundError,
    WebhookRefusedError,
} from "@/domain/webhook/webhook.error";
import { Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { UseCase } from "../use-case";

export interface DeliverWebhookPort {
    token: string;
    contentType: string | undefined;
    body: Buffer;
}

export type DeliverWebhookResult = WebhookDelivery;

/** Callers often give up after 10 seconds; a sleeping server may need more. */
const ANSWER_WITHIN_MS = 8000;

/** Tries once, then leaves the call to the queue. */
@Injectable()
export class DeliverWebhookUseCase implements UseCase<
    DeliverWebhookPort,
    DeliverWebhookResult
> {
    constructor(
        @Inject(KUMA_SERVER_CLIENT)
        private readonly client: KumaServerClient,
        @Inject(SERVER_REPOSITORY)
        private readonly servers: ServerRepository,
        @Inject(TASK_QUEUE_CLIENT)
        private readonly tasks: TaskQueueClient,
    ) {}

    async execute({
        token,
        contentType,
        body,
    }: DeliverWebhookPort): Promise<DeliverWebhookResult> {
        const server = parseServerToken(token);
        if (!server || !(await this.servers.isLinked(server.name)))
            throw new WebhookNotFoundError();

        const call = { id: randomUUID(), contentType, body };
        const status = await this.client.callWebhook(
            server,
            call,
            ANSWER_WITHIN_MS,
        );
        if (status === 404) throw new WebhookNotFoundError();
        if (status !== null && status >= 400) throw new WebhookRefusedError();
        // Under the same id: the server may have taken it without a word.
        if (status === null) await this.tasks.deliverWebhook({ token, call });
        return { status };
    }
}
