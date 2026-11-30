import { AuthenticationRequiredError } from "@/utils/errors";

/**
 * Who is making the request: a signed-in user (Kratos identity ID, the `sub`
 * of the Hydra access token) or `null` for an anonymous visitor.
 */
export type Viewer = { userId: string } | null;

export type SignedInViewer = NonNullable<Viewer>;

export function assertSignedIn(
    viewer: Viewer,
): asserts viewer is SignedInViewer {
    if (!viewer) throw new AuthenticationRequiredError();
}

export const viewerId = (viewer: Viewer): string | null =>
    viewer?.userId ?? null;
