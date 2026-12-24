import { RunDueRoutinesUseCase } from "@/domain/use-cases/mutate/run-due-routines.use-case";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { Injectable, Logger } from "@nestjs/common";

const EVERY_MS = 5000;

/** The clock of every user's routines. */
@Injectable()
export class ClockTask implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(ClockTask.name);
    private timer: NodeJS.Timeout | null = null;
    private stopped = false;

    constructor(private readonly runDueRoutines: RunDueRoutinesUseCase) {}

    onApplicationBootstrap() {
        void this.tick();
    }

    onModuleDestroy() {
        this.stopped = true;
        if (this.timer) clearTimeout(this.timer);
    }

    /** The next one waits for this one. */
    private async tick() {
        try {
            await this.runDueRoutines.execute({ now: new Date() });
        } catch (error) {
            this.logger.error((error as Error).message);
        }
        if (!this.stopped)
            this.timer = setTimeout(() => void this.tick(), EVERY_MS);
    }
}
