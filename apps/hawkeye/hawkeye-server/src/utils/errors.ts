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
