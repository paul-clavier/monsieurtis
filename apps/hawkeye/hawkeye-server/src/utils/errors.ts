export class DomainError extends Error {
    constructor(
        readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = code;
    }
}

export class ObjectNotFoundError<
    Identifiers extends object,
> extends DomainError {
    constructor(name: string, identifiers: Identifiers) {
        super(
            `${name}NotFound`,
            `${name} not found: ${JSON.stringify(identifiers)}`,
        );
    }
}

export class TooSlowError extends DomainError {
    constructor() {
        super("TooSlow", "This takes too long to work out: filter it more");
    }
}

/** Asked too often: 429. */
export class LimitError extends DomainError {
    constructor(message: string) {
        super("Limit", message);
    }
}

/** 403. */
export class ForbiddenError extends DomainError {
    constructor(message: string) {
        super("Forbidden", message);
    }
}

/** Something that this server needs isn't there: 503. */
export class UnavailableError extends DomainError {
    constructor(message: string) {
        super("Unavailable", message);
    }
}
