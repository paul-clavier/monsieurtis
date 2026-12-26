import { DomainError } from "@/utils/errors";

export class ToolNotFoundError extends DomainError {
    constructor(name: string) {
        super("ToolNotFound", `No tool is called ${name}`);
    }
}

export class InvalidToolArgumentsError extends DomainError {
    constructor(message: string) {
        super("InvalidToolArguments", message);
    }
}
