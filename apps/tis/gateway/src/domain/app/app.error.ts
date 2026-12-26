import { DomainError } from "@/utils/errors";
import type { App } from "./app.entity";

/** It is down, too slow, or doesn't answer what it should. */
export class AppUnavailableError extends DomainError {
    constructor(app: Pick<App, "id">, reason: string) {
        super("AppUnavailable", `${app.id} doesn't answer: ${reason}`);
    }
}
