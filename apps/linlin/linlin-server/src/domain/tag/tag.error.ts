import { ConflictError } from "@/utils/errors";

export class TagAlreadyExistsError extends ConflictError {
    constructor(name: string) {
        super("TagAlreadyExists", `The tag "${name}" already exists`);
    }
}
