import { DomainError } from "@/utils/errors";

export class SourceFileMissingError extends DomainError {
    constructor(key: string) {
        super("SourceFileMissing", `"${key}" was never fetched`);
    }
}

export class SourceFileShrankError extends DomainError {
    constructor(key: string, before: number, after: number) {
        super(
            "SourceFileShrank",
            `"${key}" went from ${before} to ${after} characters. The kept copy was not replaced: check the source`,
        );
    }
}

export class SourceUnavailableError extends DomainError {
    constructor(key: string, reason: string) {
        super("SourceUnavailable", `"${key}" could not be fetched: ${reason}`);
    }
}
