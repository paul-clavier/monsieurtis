import { DomainError } from "@/utils/errors";

export class ReleaseNotFoundError extends DomainError {
    constructor() {
        super("ReleaseNotFound", "There is no such version of Kuma");
    }
}

export class SignInRefusedError extends DomainError {
    constructor() {
        super("SignInRefused", "The sign-in could not be verified");
    }
}

export class StorageNotSetUpError extends DomainError {
    constructor() {
        super("StorageNotSetUp", "This server has no place for files");
    }
}
