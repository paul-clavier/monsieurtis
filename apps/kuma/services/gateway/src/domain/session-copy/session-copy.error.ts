import { DomainError } from "@/utils/errors";

export class SessionCopyNotFoundError extends DomainError {
    constructor() {
        super("SessionCopyNotFound", "This session isn't online");
    }
}

export class SessionCopyDeletedError extends DomainError {
    constructor() {
        super("SessionCopyDeleted", "This session was deleted");
    }
}

/** The part doesn't go where the last one ends. */
export class WrongOffsetError extends DomainError {
    constructor() {
        super("WrongOffset", "Another computer added to this session");
    }
}

export class KeyProofExistsError extends DomainError {
    constructor() {
        super("KeyProofExists", "There is a recovery key already");
    }
}

export class ContentSizeError extends DomainError {
    constructor() {
        super("ContentSize", "This is empty, or too large");
    }
}

export class StorageFullError extends DomainError {
    constructor() {
        super("StorageFull", "There is no room left for your sessions");
    }
}

export class StorageNotSetUpError extends DomainError {
    constructor() {
        super("StorageNotSetUp", "Sessions can't be uploaded yet");
    }
}
