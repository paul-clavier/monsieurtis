import {
    ConflictError,
    DomainError,
    ObjectNotFoundError,
} from "@/utils/errors";
import { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type {
    SetupHasPrivateDescendantsDetails,
    SetupRefDTO,
    SetupUsedByPublicSetupsDetails,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";

export class SetupNotFoundError extends ObjectNotFoundError<
    Pick<Setup, "id" | "name">
> {
    constructor(identifiers: Partial<Pick<Setup, "id" | "name">>) {
        super("Setup", identifiers);
    }
}

export class SetupAlreadyExistsError extends ConflictError {
    constructor(name: string) {
        super("SetupAlreadyExists", `A setup named "${name}" already exists`);
    }
}

const ref = (setup: Pick<Setup, "id" | "label">): SetupRefDTO => ({
    id: setup.id,
    label: setup.label,
});

/** A public setup would contain private sub-setups. */
export class SetupHasPrivateDescendantsError extends DomainError {
    declare readonly details: SetupHasPrivateDescendantsDetails;

    constructor(own: Setup[], foreignCount: number) {
        const details: SetupHasPrivateDescendantsDetails = {
            ownPrivateDescendants: own.map(ref),
            foreignPrivateCount: foreignCount,
            canPublishAll: foreignCount === 0,
        };
        super(
            "SetupHasPrivateDescendants",
            foreignCount === 0
                ? "A public setup can only be made of public setups. Make its sub-setups public too?"
                : "A public setup can only be made of public setups, and some of its sub-setups are private setups you don't own",
            details,
        );
    }
}

/** A setup used by a public setup cannot become private. */
export class SetupUsedByPublicSetupsError extends DomainError {
    declare readonly details: SetupUsedByPublicSetupsDetails;

    constructor(parents: Setup[]) {
        const details: SetupUsedByPublicSetupsDetails = {
            publicParents: parents.map(ref),
        };
        super(
            "SetupUsedByPublicSetups",
            `This setup is used by public setups (${parents
                .map((parent) => parent.label)
                .join(", ")}), so it must stay public`,
            details,
        );
    }
}

/** A nested new sub-setup was marked private under a public parent. */
export class InvalidSubSetupVisibilityError extends DomainError {
    constructor(label: string) {
        super(
            "InvalidSubSetupVisibility",
            `"${label}" is part of a public setup, so it must be public too`,
        );
    }
}

/**
 * The database refused a write that would break the visibility invariant
 * (raced with a concurrent change). Safe to retry after a refresh.
 */
export class SetupVisibilityConflictError extends ConflictError {
    constructor() {
        super(
            "SetupVisibilityConflict",
            "Setup visibility changed meanwhile: a public setup cannot contain private sub-setups. Refresh and try again",
        );
    }
}

/** A setup cannot be made of itself, directly or through its sub-setups. */
export class SetupCycleError extends DomainError {
    constructor() {
        super(
            "SetupCycle",
            "A setup cannot be made of itself, even through its sub-setups",
        );
    }
}
