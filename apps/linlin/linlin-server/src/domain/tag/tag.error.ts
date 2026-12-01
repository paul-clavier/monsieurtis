import { ConflictError, ObjectNotFoundError } from "@/utils/errors";
import { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";

export class TagAlreadyExistsError extends ConflictError {
    constructor(name: string) {
        super("TagAlreadyExists", `The tag "${name}" already exists`);
    }
}

export class TagNotFoundError extends ObjectNotFoundError<Pick<Tag, "name">> {
    constructor(name: string) {
        super("Tag", { name });
    }
}
