import { Cron } from "croner";

/**
 * The next time of a cron expression, or `null` when it is wrong or never
 * comes. Without seconds: nothing runs more often than every minute.
 */
export const nextTime = (
    cron: string,
    after = new Date(),
    timeZone: string | null = null,
): Date | null => {
    if (cron.trim().split(/\s+/).length !== 5) return null;
    try {
        return new Cron(cron, timeZone ? { timezone: timeZone } : {}).nextRun(
            after,
        );
    } catch {
        return null;
    }
};
