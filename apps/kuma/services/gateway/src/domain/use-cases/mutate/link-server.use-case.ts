import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
import { parseServerToken } from "@/domain/delivery/kuma-server.entity";
import {
    KUMA_SERVER_CLIENT,
    ROUTINE_REPOSITORY,
    SERVER_REPOSITORY,
    TASK_QUEUE_CLIENT,
} from "@/domain/injection-tokens";
import { ServerNotConfirmedError } from "@/domain/routine/routine.error";
import type { RoutineRepository } from "@/domain/routine/routine.repository";
import type { ServerRepository } from "@/domain/server/server.repository";
import type { TaskQueueClient } from "@/domain/task/task-queue.client";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface LinkServerPort {
    /** The one of the server's clock. */
    token: string;
    userId: string;
}

/** Someone who signed in says which server is theirs. */
@Injectable()
export class LinkServerUseCase implements UseCase<LinkServerPort, void> {
    constructor(
        @Inject(KUMA_SERVER_CLIENT)
        private readonly client: KumaServerClient,
        @Inject(SERVER_REPOSITORY)
        private readonly servers: ServerRepository,
        @Inject(ROUTINE_REPOSITORY)
        private readonly routines: RoutineRepository,
        @Inject(TASK_QUEUE_CLIENT)
        private readonly tasks: TaskQueueClient,
    ) {}

    async execute({ token, userId }: LinkServerPort): Promise<void> {
        const server = parseServerToken(token);
        // Only its user has this token: the server itself says it is right.
        if (!server || (await this.client.knowsClock(server)) !== 204)
            throw new ServerNotConfirmedError();
        await this.servers.link(server.name, userId);
        // Those it had before a sign-out run again.
        const nextRunAt = await this.routines.findNextRunAt();
        if (nextRunAt) await this.tasks.runRoutinesAt(nextRunAt);
    }
}
