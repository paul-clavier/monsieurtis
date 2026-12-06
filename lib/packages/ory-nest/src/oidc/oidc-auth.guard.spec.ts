import type { ExecutionContext } from "@nestjs/common";
import { UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it } from "vitest";

import {
    InvalidAccessTokenError,
    type AccessTokenVerifier,
} from "@monsieurtis/ory";

import { AcceptClients, RequireAuth } from "./auth.decorators";
import { OidcAuthGuard } from "./oidc-auth.guard";

const verify: AccessTokenVerifier = (token) =>
    token === "bad"
        ? Promise.reject(new InvalidAccessTokenError("bad token"))
        : Promise.resolve({ sub: "user-1", clientId: token, scopes: [] });

class Api {
    @RequireAuth()
    rest() {}

    @RequireAuth()
    @AcceptClients("app-mcp")
    mcp() {}

    open() {}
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

const guard = new OidcAuthGuard(new Reflector(), verify, ["app"]);

describe("OidcAuthGuard", () => {
    it("accepts the API's own client on its routes", async () => {
        const { ctx, request } = context("rest", "app");
        await expect(guard.canActivate(ctx)).resolves.toBe(true);
        expect(request.user).toMatchObject({ sub: "user-1", clientId: "app" });
    });

    it("rejects another client on the API's own routes", async () => {
        await expect(
            guard.canActivate(context("rest", "app-mcp").ctx),
        ).rejects.toBeInstanceOf(UnauthorizedException);
        await expect(
            guard.canActivate(context("open", "app-mcp").ctx),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("accepts only the named clients on an @AcceptClients route", async () => {
        await expect(
            guard.canActivate(context("mcp", "app-mcp").ctx),
        ).resolves.toBe(true);
        await expect(
            guard.canActivate(context("mcp", "app").ctx),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("keeps anonymous requests anonymous, unless sign-in is required", async () => {
        await expect(guard.canActivate(context("open").ctx)).resolves.toBe(
            true,
        );
        await expect(
            guard.canActivate(context("mcp").ctx),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("rejects an invalid token", async () => {
        await expect(
            guard.canActivate(context("open", "bad").ctx),
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });
});
