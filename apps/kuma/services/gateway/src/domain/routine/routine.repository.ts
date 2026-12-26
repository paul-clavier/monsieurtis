import type { KumaServer } from "@/domain/delivery/kuma-server.entity";
import type { Routine } from "./routine.entity";

export interface RoutineRepository {
    findByServer: (name: string) => Promise<Routine[]>;
    findDue: (now: Date, limit: number) => Promise<Routine[]>;
    /** When the first of all the routines is due. */
    findNextRunAt: () => Promise<Date | null>;
    /** All the routines of a server, in place of those it had. */
    replace: (server: KumaServer, routines: Routine[]) => Promise<void>;
    /** Moves it to its next run. `false`: it changed since it was read. */
    claim: (routine: Routine, nextRunAt: Date) => Promise<boolean>;
    /** The call was taken. */
    reached: (routine: Routine) => Promise<void>;
    /** Runs it sooner than planned, if it is still planned for `from`. */
    retryAt: (routine: Routine, from: Date, at: Date) => Promise<void>;
    /** Its server doesn't know it: forgotten after `limit` times in a row. */
    missed: (routine: Routine, limit: number) => Promise<void>;
}
