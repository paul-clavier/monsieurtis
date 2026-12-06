import { DomainError } from "@/utils/errors";

export class RecipeHostNotAllowedError extends DomainError {
    constructor(host: string, allowed: readonly string[]) {
        super(
            "RecipeHostNotAllowed",
            `Cannot import from ${host}: only ${allowed.join(", ")}`,
        );
    }
}

export class RecipeImportError extends DomainError {
    constructor(url: string, reason: string) {
        super(
            "RecipeImportFailed",
            `Cannot read a recipe at ${url}: ${reason}`,
        );
    }
}
