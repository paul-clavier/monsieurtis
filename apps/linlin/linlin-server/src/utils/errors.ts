export class DomainError extends Error {
    constructor(
        public readonly code: string,
        message: string,
        /** Structured payload returned to the client alongside `code`. */
        public readonly details?: object,
    ) {
        super(message);
        this.name = code;
    }
}

export class ObjectNotFoundError<T extends object> extends DomainError {
    constructor(
        public readonly entity: string,
        public readonly identifiers: Partial<T>,
    ) {
        super(
            `${entity}NotFound`,
            `${entity} not found: ${JSON.stringify(identifiers)}`,
        );
    }
}

export class ConflictError extends DomainError {}

/** The action needs a signed-in user. */
export class AuthenticationRequiredError extends DomainError {
    constructor() {
        super("AuthenticationRequired", "Sign in to do this");
    }
}

/** Signed in, can see the object, but may not act on it. */
export class ForbiddenError extends DomainError {}
