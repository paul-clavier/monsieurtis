import type { Viewer } from "@/domain/auth/viewer";
import { ForbiddenError } from "@/utils/errors";
import { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { SetupNotFoundError } from "./setup.error";

/**
 * Access rules for setups — the single place they are written down.
 *
 *   read   public setups: everyone (anonymous included)
 *          private setups: their owner only
 *   write  the owner only (update, delete, photos), public or not
 *
 * A setup the viewer cannot read is reported as *not found*, never as
 * forbidden, so private setups don't leak their existence.
 */
type Owned = Pick<Setup, "ownerId" | "isPublic">;

export const isOwner = (viewer: Viewer, setup: Owned): boolean =>
    viewer !== null && setup.ownerId === viewer.userId;

export const canView = (viewer: Viewer, setup: Owned): boolean =>
    setup.isPublic || isOwner(viewer, setup);

/** Throws not-found if unreadable, forbidden if readable but not owned. */
export const assertCanEdit = (
    viewer: Viewer,
    setup: Owned & Pick<Setup, "id">,
): void => {
    if (!canView(viewer, setup)) throw new SetupNotFoundError({ id: setup.id });
    if (!isOwner(viewer, setup)) {
        throw new ForbiddenError(
            "SetupNotOwned",
            "Only the author of this setup can change it",
        );
    }
};
