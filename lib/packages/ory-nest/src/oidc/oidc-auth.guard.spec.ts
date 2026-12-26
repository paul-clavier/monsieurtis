import type { ExecutionContext } from "@nestjs/common";
import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it } from "vitest";

import {
    InvalidAccessTokenError,
    type AccessTokenVerifier,
} from "@monsieurtis/ory";

import { RequireAuth, RequireRole, RequireScope } from "./auth.decorators";
import { OidcAuthGuard } from "./oidc-auth.guard";

/**
 * Tokens: `<who>`, `<who>|<scope>` or `<who>|<scope>|<role>`. `none` has access
 * to no app, and `other` has its role in another one.
 */
const verify: AccessTokenVerifier = (token) =>
    token === "bad"
        ? Promise.reject(new InvalidAccessTokenError("bad token"))
        : Promise.resolve({
              sub: "user-1",
              clientId: token.split("|")[0]!,
              scopes: token.split("|").slice(1, 2),
              apps: appsOf(token),
          });

const appsOf = (token: string): Map<string, string[]> => {
    const [who, , ...roles] = token.split("|");
    if (who === "none") return new Map();
    if (who === "other")
        return new Map([
            ["app", []],
            ["other", roles],
        ]);
    return new Map([["app", roles]]);
};

class Api {
    @RequireAuth()
    rest() {}

    open() {}

    @RequireScope("app:read")
    read() {}

    @RequireScope("app:catalog")
    @RequireRole("admin")
    admin() {}
}

const context = (handler: keyof Api, token?: string) => {
    const request: { headers: { authorization?: string }; user?: unknown } = {
        headers: token ? { authorization: `Bearer ${token}` } : {},
    };
    const ctx = {
        getType: () => "http",
        getHandler: () => Api.prototype[handler],
        getClass: () => Api,
        switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { ctx, request };
};

const guard = new OidcAuthGuard(new Reflector(), verify, "app");

describe("OidcAuthGuard", () => {
    it("accepts the API's own client on its routes", async () => {
        const { ctx, request } = context("rest", "app");
        await expect(guard.canActivate(ctx)).resolves.toBe(true);
        expect(request.user).toMatchObject({ sub: "user-1", clientId: "app" });
    });

    it("refuses a user without access to the app", async () => {
        const { ctx } = context("open", "none");
        await expect(guard.canActivate(ctx)).rejects.toMatchObject({
            status: 403,
            response: { code: "AppAccessRequired" },
        });
    });

    it("ignores the roles the user has in other apps", async () => {
        const { ctx } = context("admin", "other|app:catalog|admin");
        await expect(guard.canActivate(ctx)).rejects.toMatchObject({
            response: { code: "RoleRequired" },
        });
    });

    it("asks for no app when the API covers several", async () => {
        const gateway = new OidcAuthGuard(new Reflector(), verify, null);
        const { ctx } = context("rest", "none");
        await expect(gateway.canActivate(ctx)).resolves.toBe(true);
    });

    it("keeps anonymous requests anonymous, unless sign-in is required", async () => {
        await expect(guard.canActivate(context("open").ctx)).resolves.toBe(
            true,
        );
        await expect(
            guard.canActivate(context("rest").ctx),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("lets anonymous requests read, but not a token without the scope", async () => {
        await expect(guard.canActivate(context("read").ctx)).resolves.toBe(
            true,
        );
        await expect(
            guard.canActivate(context("read", "app|app:read").ctx),
        ).resolves.toBe(true);
        await expect(
            guard.canActivate(context("read", "app|app:write").ctx),
        ).rejects.toMatchObject({
            status: 403,
            response: { code: "InsufficientScope" },
        });
    });

    it("needs both the scope and the role", async () => {
        const as = (token?: string) =>
            guard.canActivate(context("admin", token).ctx);
        await expect(as("app|app:catalog|admin")).resolves.toBe(true);
        await expect(as("app|app:catalog")).rejects.toMatchObject({
            response: { code: "RoleRequired" },
        });
        await expect(as("app|app:write|admin")).rejects.toBeInstanceOf(
            ForbiddenException,
        );
        await expect(as()).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("rejects an invalid token", async () => {
        await expect(
            guard.canActivate(context("open", "bad").ctx),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });
});
