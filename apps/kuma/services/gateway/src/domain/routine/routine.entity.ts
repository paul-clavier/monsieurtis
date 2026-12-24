import type { KumaServer } from "@/domain/delivery/kuma-server.entity";
import { Cron } from "croner";
import { InvalidScheduleError } from "./routine.error";

/** When to call a Kuma server. What the routine does is only known there. */
export interface Routine {
    id: string;
    server: KumaServer;
    cron: string;
    timeZone: string;
    nextRunAt: Date;
}

export type RoutineSchedule = Pick<Routine, "id" | "cron" | "timeZone">;

export const nextRun = (
    { id, cron, timeZone }: RoutineSchedule,
    after: Date,
): Date => {
    // No seconds: nothing should run more often than every minute.
    if (cron.trim().split(/\s+/).length !== 5)
        throw new InvalidScheduleError(id);
    let next: Date | null;
    try {
        next = new Cron(cron, { timezone: timeZone }).nextRun(after);
    } catch {
        throw new InvalidScheduleError(id);
    }
    if (!next) throw new InvalidScheduleError(id);
    return next;
};
