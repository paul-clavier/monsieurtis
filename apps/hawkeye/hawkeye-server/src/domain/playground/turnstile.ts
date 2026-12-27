import { LimitError } from "@/utils/errors";

const MINUTE_MS = 60_000;

export interface Limits {
    /** Of all visitors together. */
    running: number;
    /** For one visitor. */
    perMinute: number;
}

/**
 * Lets a visitor run one thing at a time, and so many in a minute. It is kept in
 * memory: each server counts for itself.
 */
export class Turnstile {
    private readonly running = new Set<string>();
    private readonly starts = new Map<string, number[]>();

    constructor(
        private readonly limits: Limits,
        private readonly now: () => number = Date.now,
    ) {}

    async pass<Result>(
        visitor: string,
        run: () => Promise<Result>,
    ): Promise<Result> {
        if (this.running.has(visitor)) {
            throw new LimitError("Your last query is still running.");
        }
        if (this.running.size >= this.limits.running) {
            throw new LimitError(
                "Others are querying right now. Try again in a moment.",
            );
        }
        this.count(visitor);
        this.running.add(visitor);
        try {
            return await run();
        } finally {
            this.running.delete(visitor);
        }
    }

    private count(visitor: string) {
        const since = this.now() - MINUTE_MS;
        for (const [other, starts] of this.starts) {
            const recent = starts.filter((start) => start > since);
            if (recent.length > 0) this.starts.set(other, recent);
            else this.starts.delete(other);
        }
        const starts = this.starts.get(visitor) ?? [];
        if (starts.length >= this.limits.perMinute) {
            throw new LimitError("That's a lot of queries. Wait a minute.");
        }
        this.starts.set(visitor, [...starts, this.now()]);
    }
}
