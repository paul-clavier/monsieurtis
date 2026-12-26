import { Injectable, Logger } from "@nestjs/common";
import { setTimeout as sleep } from "node:timers/promises";

const RETRY_AFTER_MS = [1000, 3000, 10_000, 30_000, 60_000];

/** Calls that are sent again until a sleeping server has taken them. */
@Injectable()
export class DeliveryService {
    private readonly logger = new Logger(DeliveryService.name);

    /**
     * To wait for: this service has no CPU once it has answered.
     * `null` once it was given up.
     */
    async deliver(
        id: string,
        send: () => Promise<number | null>,
    ): Promise<number | null> {
        for (const wait of [0, ...RETRY_AFTER_MS]) {
            await sleep(wait);
            const status = await send();
            if (status !== null) return status;
        }
        // Never the token: whoever has it can make the call.
        this.logger.warn(`Call ${id} was given up`);
        return null;
    }
}
