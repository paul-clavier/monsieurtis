import { DeliveryService } from "@/domain/delivery/delivery.service";
import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
import {
    KUMA_SERVER_CLIENT,
    ROUTINE_REPOSITORY,
    TASK_QUEUE_CLIENT,
} from "@/domain/injection-tokens";
import type { Routine } from "@/domain/routine/routine.entity";
import { nextRun } from "@/domain/routine/routine.entity";
import type { RoutineRepository } from "@/domain/routine/routine.repository";
import type { TaskQueueClient } from "@/domain/task/task-queue.client";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { UseCase } from "../use-case";

export interface RunDueRoutinesPort {
    now: Date;
}

const AT_ONCE = 50;
/** After a server couldn't be reached for a while. */
const TRY_AGAIN_MS = 5 * 60_000;
/** Then the server was deleted, or its routine without a word. */
const MAX_MISSES = 10;

/**
 * Calls the servers whose routines are due. The next time is stored first: a
 * routine missed while the clock was stopped runs once, however many it missed,
 * and two clocks can't both run it. Then the queue is asked for the next time,
 * before the calls: a sleeping server can't delay the other routines.
 */
@Injectable()
export class RunDueRoutinesUseCase implements UseCase<
    RunDueRoutinesPort,
    void
> {
    private readonly logger = new Logger(RunDueRoutinesUseCase.name);

    constructor(
        @Inject(KUMA_SERVER_CLIENT)
        private readonly client: KumaServerClient,
        @Inject(ROUTINE_REPOSITORY)
        private readonly routines: RoutineRepository,
        private readonly deliveries: DeliveryService,
        @Inject(TASK_QUEUE_CLIENT)
        private readonly tasks: TaskQueueClient,
    ) {}

    async execute({ now }: RunDueRoutinesPort): Promise<void> {
        const claimed: { routine: Routine; next: Date }[] = [];
        for (const routine of await this.routines.findDue(now, AT_ONCE)) {
            let next: Date;
            try {
                next = nextRun(routine, now);
            } catch {
                // It never comes again: it can't stay in front of the others.
                await this.routines.missed(routine, 1);
                continue;
            }
            if (await this.routines.claim(routine, next))
                claimed.push({ routine, next });
        }
        try {
            await this.wakeUpForNext();
        } finally {
            // These were taken: no other clock runs them.
            const calls = await Promise.allSettled(
                claimed.map(({ routine, next }) => this.call(routine, next)),
            );
            for (const call of calls)
                if (call.status === "rejected")
                    this.logger.error((call.reason as Error).message);
        }
    }

    private async wakeUpForNext() {
        const nextRunAt = await this.routines.findNextRunAt();
        if (nextRunAt) await this.tasks.runRoutinesAt(nextRunAt);
    }

    private async call(routine: Routine, next: Date) {
        const id = `${routine.id}-${routine.nextRunAt.getTime()}`;
        const status = await this.deliveries.deliver(id, () =>
            this.client.startRoutine(routine.server, routine.id, { id }),
        );
        if (status === null) {
            const again = new Date(Date.now() + TRY_AGAIN_MS);
            if (again < next) {
                await this.routines.retryAt(routine, next, again);
                await this.tasks.runRoutinesAt(again);
            }
        } else if (status === 404)
            await this.routines.missed(routine, MAX_MISSES);
        else await this.routines.reached(routine);
    }
}
