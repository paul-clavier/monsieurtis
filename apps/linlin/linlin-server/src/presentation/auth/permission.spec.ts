import { AppModule } from "@/app.module";
import { REQUIRE_AUTH_KEY, REQUIRE_ROLE_KEY } from "@monsieurtis/ory-nest";
import { RequestMethod, type Type } from "@nestjs/common";
import { METHOD_METADATA } from "@nestjs/common/constants";
import { MetadataScanner, ModulesContainer, NestFactory } from "@nestjs/core";
import { beforeAll, describe, expect, it } from "vitest";
import { PERMISSION_KEY } from "./permission.decorator";

/** Anyone can call these: there is nothing of anyone's in them. */
const OPEN = ["AppController.getHello", "OpenApiController.get"];

interface Route {
    name: string;
    method: RequestMethod;
    permission: unknown;
    signedIn: unknown;
    role: unknown;
}

const readRoutes = async (): Promise<Route[]> => {
    const app = await NestFactory.createApplicationContext(AppModule, {
        preview: true,
        logger: false,
    });
    const controllers = [...app.get(ModulesContainer).values()]
        .flatMap((module) => [...module.controllers.values()])
        .map(({ metatype }) => metatype as Type);
    return controllers.flatMap((controller) => {
        const prototype = controller.prototype as Record<string, object>;
        return new MetadataScanner()
            .getAllMethodNames(prototype)
            .filter((name) =>
                Reflect.hasMetadata(METHOD_METADATA, prototype[name]!),
            )
            .map((name) => {
                const read = (key: string): unknown =>
                    Reflect.getMetadata(key, prototype[name]!) ??
                    Reflect.getMetadata(key, controller);
                return {
                    name: `${controller.name}.${name}`,
                    method: read(METHOD_METADATA) as RequestMethod,
                    permission: read(PERMISSION_KEY),
                    signedIn: read(REQUIRE_AUTH_KEY),
                    role: read(REQUIRE_ROLE_KEY),
                };
            });
    });
};

describe("permissions", () => {
    let routes: Route[];
    beforeAll(async () => {
        routes = await readRoutes();
    });

    it("are set on every route, the hidden ones too", () => {
        expect(routes.length).toBeGreaterThan(30);
        expect(
            routes
                .filter(({ permission }) => !permission)
                .map(({ name }) => name)
                .sort(),
        ).toEqual(OPEN);
    });

    it("never let a signed-out visitor write", () => {
        expect(
            routes.filter(
                ({ method, signedIn, permission }) =>
                    permission && method !== RequestMethod.GET && !signedIn,
            ),
        ).toEqual([]);
    });

    it("ask for an admin wherever the shared catalog changes", () => {
        const catalog = routes.filter(
            ({ name, method }) =>
                /^(Ingredient|Tag|TagGroup)Controller\./.test(name) &&
                [RequestMethod.PATCH, RequestMethod.DELETE].includes(method),
        );
        expect(catalog).toHaveLength(7);
        for (const { permission, role } of catalog) {
            expect([permission, role]).toEqual(["linlin:catalog", "admin"]);
        }
    });
});
