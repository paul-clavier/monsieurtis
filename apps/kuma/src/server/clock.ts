import { setTimeout as sleep } from "node:timers/promises";

const RETRY_AFTER_MS = [2000, 10_000, 30_000, 60_000, 5 * 60_000];
/** The gateway calls this server back before it answers. */
const TIMEOUT_MS = 90_000;

export interface Schedule {
    id: string;
    cron: string;
    timeZone: string;
}

/**
 * The routines' clock isn't here, where it would be paid for around the clock:
 * it is MonsieurTis's gateway, which calls this server when a routine is due.
 * This tells it the routines, and goes on until it knows them.
 */
export class Clock {
    error: string | null = null;
    private told: string | null = null;
    private telling: Promise<void> | null = null;

    constructor(
        /** With this server's token. */
        private readonly url: string,
        private readonly routines: () => Schedule[],
        private readonly changed: () => void,
    ) {}

    /** To call whenever routines may have changed. */
    update() {
        this.telling ??= this.tell().finally(() => {
            this.telling = null;
        });
    }

    private async tell() {
        for (let failed = 0; ; ) {
            const now = JSON.stringify({ routines: this.routines() });
            if (now === this.told) return;
            const error = await this.put(now);
            if (error !== this.error) {
                this.error = error;
                this.changed();
            }
            if (!error) {
                this.told = now;
                failed = 0;
                continue;
            }
            console.error(`The clock wasn't told the routines: ${error}`);
            await sleep(
                RETRY_AFTER_MS[Math.min(failed++, RETRY_AFTER_MS.length - 1)],
            );
        }
    }

    private async put(body: string): Promise<string | null> {
        try {
            const response = await fetch(this.url, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body,
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
            await response.body?.cancel();
            return response.ok ? null : `It answered ${response.status}`;
        } catch {
            return "It can't be reached";
        }
    }
}
