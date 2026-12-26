import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
import { parseServerToken } from "@/domain/delivery/kuma-server.entity";
import {
    KUMA_SERVER_CLIENT,
    ROUTINE_REPOSITORY,
    SERVER_REPOSITORY,
    TASK_QUEUE_CLIENT,
} from "@/domain/injection-tokens";
import type { RoutineSchedule } from "@/domain/routine/routine.entity";
import { nextRun } from "@/domain/routine/routine.entity";
import {
    ServerNotConfirmedError,
    ServerNotLinkedError,
} from "@/domain/routine/routine.error";
import type { RoutineRepository } from "@/domain/routine/routine.repository";
import type { ServerRepository } from "@/domain/server/server.repository";
import type { TaskQueueClient } from "@/domain/task/task-queue.client";
import { Inject, Injectable } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface ReplaceRoutinesPort {
    token: string;
    routines: RoutineSchedule[];
}

/** A Kuma server says which routines it has, whenever they change. */
@Injectable()
export class ReplaceRoutinesUseCase implements UseCase<
    ReplaceRoutinesPort,
    void
> {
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

    async execute({ token, routines }: ReplaceRoutinesPort): Promise<void> {
        const server = parseServerToken(token);
        // The server itself is asked: nobody else can change its routines.
        if (!server || (await this.client.knowsClock(server)) !== 204)
            throw new ServerNotConfirmedError();

        if (!(await this.servers.isLinked(server.name)))
            throw new ServerNotLinkedError();

        const now = new Date();
        const earlier = await this.routines.findByServer(server.name);
        await this.routines.replace(
            server,
            routines.map((schedule) => {
                const same = earlier.find(
                    (r) =>
                        r.id === schedule.id &&
                        r.cron === schedule.cron &&
                        r.timeZone === schedule.timeZone,
                );
                return {
                    ...schedule,
                    server,
                    // One that is due right now stays due.
                    nextRunAt: same?.nextRunAt ?? nextRun(schedule, now),
                };
            }),
        );
        const nextRunAt = await this.routines.findNextRunAt();
        if (nextRunAt) await this.tasks.runRoutinesAt(nextRunAt);
    }
}
