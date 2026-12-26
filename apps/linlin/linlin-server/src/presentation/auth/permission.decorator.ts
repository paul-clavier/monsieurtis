import {
    REQUIRE_SCOPE_KEY,
    RequireAuth,
    RequireRole,
    RequireScope,
} from "@monsieurtis/ory-nest";
import { applyDecorators } from "@nestjs/common";

/**
 * What can be done with Linlin, as OAuth scopes. The clients that may ask for
 * each are in `infra/identity/variables.tf`.
 */
export const PERMISSIONS = {
    "linlin:read": "See your setups and cook-ups",
    "linlin:write":
        "Change your setups, photos and cook-ups, add ingredients and tags",
    "linlin:catalog":
        "Change or delete the ingredients and tags that everyone shares (admins only)",
} as const;
export type PermissionName = keyof typeof PERMISSIONS;

/**
 * Who can call a route. Three things must agree:
 *
 *   the client   its token has the scope (`linlin:write`…)
 *   the person   an admin of Linlin in Keto, for `linlin:catalog`
 *   the object   theirs, for a setup or a cook-up: see the use cases
 *
 * Reads are open to anonymous visitors, unless `@RequireAuth()` is there too.
 * The OpenAPI spec is made from it.
 */
export const Permission = (name: PermissionName): MethodDecorator =>
    applyDecorators(
        RequireScope(name),
        ...(name === "linlin:write" ? [RequireAuth()] : []),
        ...(name === "linlin:catalog" ? [RequireRole("admin")] : []),
    );

export { REQUIRE_SCOPE_KEY as PERMISSION_KEY };
