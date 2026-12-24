import type { BeforeApplicationShutdown } from "@nestjs/common";
import { Injectable, Logger } from "@nestjs/common";
import { setTimeout as sleep } from "node:timers/promises";

const RETRY_AFTER_MS = [1000, 3000, 10_000, 30_000, 60_000];
/** Each one keeps its body in memory. */
const MAX_PENDING = 200;

/** Calls that are sent again until a sleeping server has taken them. */
@Injectable()
export class DeliveryService implements BeforeApplicationShutdown {
    private readonly logger = new Logger(DeliveryService.name);
    private readonly pending = new Set<Promise<unknown>>();

    get isFull() {
        return this.pending.size >= MAX_PENDING;
    }

    /** `null` once it was given up. */
    deliver(
        id: string,
        send: () => Promise<number | null>,
    ): Promise<number | null> {
        const attempts = async () => {
            for (const wait of [0, ...RETRY_AFTER_MS]) {
                await sleep(wait);
                const status = await send();
                if (status !== null) return status;
            }
            // Never the token: whoever has it can make the call.
            this.logger.warn(`Call ${id} was given up`);
            return null;
        };
        return this.track(attempts());
    }

    /** Work that a restart waits for. */
    track<T>(work: Promise<T>): Promise<T> {
        this.pending.add(work);
        const done = () => this.pending.delete(work);
        work.then(done, done);
        return work;
    }

    async beforeApplicationShutdown() {
        while (this.pending.size > 0) await Promise.allSettled(this.pending);
    }
}
