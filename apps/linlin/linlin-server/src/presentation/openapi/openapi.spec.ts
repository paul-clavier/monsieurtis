import type { OpenAPIObject } from "@nestjs/swagger";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { renderOpenApiFile } from "./openapi.file";

const FILE = fileURLToPath(
    new URL("../../../../interfaces/openapi.json", import.meta.url),
);

describe("OpenAPI spec", () => {
    let rendered: string;
    let operations: {
        route: string;
        id: string;
        signedIn: boolean;
        permission: string;
    }[];

    beforeAll(async () => {
        rendered = await renderOpenApiFile();
        const { paths } = JSON.parse(rendered) as OpenAPIObject;
        operations = Object.entries(paths).flatMap(([path, item]) =>
            Object.entries(item as Record<string, never>).map(
                ([method, operation]: [
                    string,
                    { operationId: string; security: object[] },
                ]) => ({
                    route: `${method.toUpperCase()} ${path}`,
                    id: operation.operationId,
                    signedIn: operation.security.length === 1,
                    permission: Object.values(
                        operation.security[0]!,
                    ).flat()[0] as string,
                }),
            ),
        );
    });

    it("is up to date (otherwise: `bun run openapi`)", () => {
        expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(
            JSON.parse(rendered),
        );
    });

    it("publishes 27 operations, each with its own id", () => {
        expect(new Set(operations.map(({ id }) => id)).size).toBe(27);
        expect(operations).toHaveLength(27);
    });

    it("leaves out the internal routes", () => {
        const routes = operations.map(({ route }) => route);
        expect(routes.filter((r) => /setup-views|bulk|mcp/.test(r))).toEqual(
            [],
        );
        expect(routes).not.toContain("GET /api");
        expect(routes).not.toContain("PATCH /api/ingredients");
        expect(routes).not.toContain("DELETE /api/ingredients");
    });

    it("can be read signed out only for the public reads", () => {
        expect(
            operations
                .filter(({ signedIn }) => !signedIn)
                .map(({ id }) => id)
                .sort(),
        ).toEqual([
            "ingredients_get",
            "ingredients_list",
            "photos_download",
            "setups_descendants",
            "setups_get",
            "setups_list",
            "tags_list",
        ]);
    });

    it("keeps the shared catalog for admins", () => {
        expect(
            operations
                .filter(({ permission }) => permission === "linlin:catalog")
                .map(({ id }) => id)
                .sort(),
        ).toEqual([
            "ingredients_delete",
            "ingredients_update",
            "tags_delete",
            "tags_update",
            "tags_update_group",
        ]);
    });

    it("asks linlin:read to read, linlin:write to change the rest", () => {
        for (const { route, id, permission } of operations) {
            if (permission === "linlin:catalog") continue;
            const reads = route.startsWith("GET ") || id.endsWith("_match");
            expect([id, permission]).toEqual([
                id,
                reads ? "linlin:read" : "linlin:write",
            ]);
        }
    });

    it("points only at schemas it has", () => {
        const { components } = JSON.parse(rendered) as OpenAPIObject;
        const refs = [...rendered.matchAll(/"\$ref": "([^"]+)"/g)].map(
            ([, ref]) => ref!,
        );
        const known = Object.keys(components!.schemas!).map(
            (name) => `#/components/schemas/${name}`,
        );
        expect(refs.length).toBeGreaterThan(0);
        expect(refs.filter((ref) => !known.includes(ref))).toEqual([]);
    });
});
