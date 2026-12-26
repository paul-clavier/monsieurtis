import spec from "@monsieurtis/linlin-interfaces/openapi.json";
import { describe, expect, it } from "vitest";
import type { App, OpenApiSpec } from "../app/app.entity";
import { buildTools } from "./openapi-tools";
import { canUse } from "./tool-access";
import { buildRequest } from "./tool-request";
import type { Tool } from "./tool.entity";

const APP: App = { id: "linlin", url: "https://linlin.test" };
const tools = buildTools(APP, spec as unknown as OpenApiSpec);
const tool = (name: string): Tool => tools.find((t) => t.name === name)!;
const usable = tools.filter((t) =>
    canUse(
        {
            accessToken: "",
            scopes: ["linlin:read", "linlin:write"],
            apps: new Set(["linlin"]),
        },
        t,
    ),
);

describe("the tools of Linlin", () => {
    it("are its operations, less deletes, files and the admins' ones", () => {
        expect(usable.map(({ name }) => name).sort()).toMatchInlineSnapshot(`
          [
            "linlin_cook_ups_create",
            "linlin_cook_ups_get",
            "linlin_cook_ups_list",
            "linlin_cook_ups_update",
            "linlin_ingredients_create",
            "linlin_ingredients_get",
            "linlin_ingredients_list",
            "linlin_ingredients_match",
            "linlin_photos_add_from_url",
            "linlin_setups_create",
            "linlin_setups_descendants",
            "linlin_setups_get",
            "linlin_setups_list",
            "linlin_setups_update",
            "linlin_tags_create",
            "linlin_tags_list",
            "linlin_tags_usage",
          ]
        `);
    });

    it("have names and arguments that models take", () => {
        for (const { name, inputSchema } of tools) {
            expect(name).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
            for (const argument of Object.keys(inputSchema.properties!)) {
                expect(argument).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
            }
        }
    });

    it("carry every schema they point at", () => {
        for (const { inputSchema } of tools) {
            const refs = [
                ...JSON.stringify(inputSchema).matchAll(/"\$ref":"([^"]+)"/g),
            ].map(([, ref]) => ref);
            const defs = Object.keys((inputSchema.$defs ?? {}) as object);
            for (const ref of refs) {
                expect(defs.map((name) => `#/$defs/${name}`)).toContain(ref);
            }
        }
    });

    it("are hidden without the scope, or without the app", () => {
        const caller = {
            accessToken: "",
            scopes: ["linlin:read"],
            apps: new Set(["linlin"]),
        };
        expect(canUse(caller, tool("linlin_setups_list"))).toBe(true);
        expect(canUse(caller, tool("linlin_setups_create"))).toBe(false);
        expect(
            canUse(
                { ...caller, apps: new Set(["kuma"]) },
                tool("linlin_setups_list"),
            ),
        ).toBe(false);
    });
});

describe("buildRequest", () => {
    it("puts each argument where the API wants it", () => {
        expect(
            buildRequest(tool("linlin_setups_list"), {
                search: "tarte & co",
                include: ["tags", "photos"],
            }),
        ).toEqual({
            method: "GET",
            path: "/api/setups?filters%5Bsearch%5D=tarte+%26+co&include=tags%2Cphotos",
        });
        expect(
            buildRequest(tool("linlin_ingredients_match"), {
                names: ["flour"],
            }),
        ).toMatchObject({ method: "POST", body: { names: ["flour"] } });
    });

    it("keeps a path argument in its place", () => {
        const { path } = buildRequest(tool("linlin_setups_get"), {
            id: "../tags?x=1#$&",
        });
        expect(path).toBe("/api/setups/..%2Ftags%3Fx%3D1%23%24%26");
        for (const id of ["..", ".", "", {}]) {
            expect(() =>
                buildRequest(tool("linlin_setups_get"), { id }),
            ).toThrow(/id /);
        }
    });

    it("refuses an unknown or a missing argument", () => {
        expect(() =>
            buildRequest(tool("linlin_setups_list"), { query: "x" }),
        ).toThrow(/No argument is called query/);
        expect(() =>
            buildRequest(tool("linlin_ingredients_match"), {}),
        ).toThrow("Missing: names");
    });
});
