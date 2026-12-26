import { DomainError } from "@/utils/errors";

export class InvalidScheduleError extends DomainError {
    constructor(id: string) {
        super("InvalidSchedule", `Routine ${id} has no valid schedule`);
    }
}

/** The caller isn't the server that its token names. */
export class ServerNotConfirmedError extends DomainError {
    constructor() {
        super("ServerNotConfirmed", "This Kuma server didn't confirm the call");
    }
}
