import type {
    TaskQueueClient,
    WebhookTask,
} from "@/domain/task/task-queue.client";
import type { TaskQueue } from "@monsieurtis/task-queue";
import type { OnApplicationShutdown } from "@nestjs/common";

/** The routes are those of `presentation/api/internal/task`. */
export class HttpTaskQueueClient
    implements TaskQueueClient, OnApplicationShutdown
{
    constructor(private readonly queue: TaskQueue) {}

    deliverWebhook({ token, call }: WebhookTask) {
        const { id, contentType, body = Buffer.alloc(0) } = call;
        return this.queue.add({
            path: "/tasks/webhooks",
            body: { token, id, contentType, body: body.toString("base64") },
        });
    }

    runRoutinesAt(at: Date) {
        return this.queue.add({ path: "/tasks/routines", at });
    }

    isCaller(authorization: string | undefined) {
        return this.queue.isCaller(authorization);
    }

    onApplicationShutdown() {
        this.queue.close();
    }
}
