import { ConflictError, ObjectNotFoundError } from "@/utils/errors";
import {
    Tag,
    TagGroup,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";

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

export class TagCycleError extends ConflictError {
    constructor(name: string, parentName: string) {
        super(
            "TagCycle",
            `"${parentName}" is below "${name}": it cannot be its parent`,
        );
    }
}

export class TagGroupNotFoundError extends ObjectNotFoundError<
    Pick<TagGroup, "id">
> {
    constructor(id: string) {
        super("TagGroup", { id });
    }
}

export class TagGroupAlreadyExistsError extends ConflictError {
    constructor(name: string) {
        super("TagGroupAlreadyExists", `The group "${name}" already exists`);
    }
}
