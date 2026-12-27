import { DomainError } from "@/utils/errors";

export class DatasetQueryError extends DomainError {
    constructor(message: string) {
        super("DatasetQuery", message);
    }
}
