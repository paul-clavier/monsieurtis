import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
import { parseServerToken } from "@/domain/delivery/kuma-server.entity";
import {
    KUMA_SERVER_CLIENT,
    SERVER_REPOSITORY,
} from "@/domain/injection-tokens";
import type { ServerRepository } from "@/domain/server/server.repository";
import type { WebhookTask } from "@/domain/task/task-queue.client";
import { WebhookUnreachableError } from "@/domain/webhook/webhook.error";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { UseCase } from "../use-case";

export type RetryWebhookPort = WebhookTask;

/** One more try for the queue, which makes the next one when this throws. */
@Injectable()
export class RetryWebhookUseCase implements UseCase<RetryWebhookPort, void> {
    private readonly logger = new Logger(RetryWebhookUseCase.name);

    constructor(
        @Inject(KUMA_SERVER_CLIENT)
        private readonly client: KumaServerClient,
        @Inject(SERVER_REPOSITORY)
        private readonly servers: ServerRepository,
    ) {}

    async execute({ token, call }: RetryWebhookPort): Promise<void> {
        const server = parseServerToken(token);
        if (!server || !(await this.servers.isLinked(server.name))) return;
        const status = await this.client.callWebhook(server, call);
        if (status === null) throw new WebhookUnreachableError();
        // The caller is gone: nobody else will hear about it.
        if (status >= 400)
            this.logger.warn(`Call ${call.id} was refused: ${status}`);
    }
}
