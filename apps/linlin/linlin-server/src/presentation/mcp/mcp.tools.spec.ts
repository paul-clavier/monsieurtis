import { IngredientUseCases } from "@/domain/ingredient/ingredient.use-cases";
import { PhotoDownloadError } from "@/domain/setup-photo/setup-photo.error";
import { SetupUseCases } from "@/domain/setup/setup.use-cases";
import { AddSetupPhotoFromUrlUseCase } from "@/domain/use-cases/mutate/add-setup-photo-from-url.use-case";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { MatchIngredientsUseCase } from "@/domain/use-cases/query/match-ingredients.use-case";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it, vi } from "vitest";
import { McpToolsFactory } from "./mcp.tools";

const SETUP_ID = "6f1b8c1e-1a8c-4c55-9a43-6c1d9c1f0a11";
const viewer = { userId: "user-1" };

const connect = async () => {
    const setups = { create: vi.fn().mockResolvedValue(SETUP_ID) };
    const match = { execute: vi.fn().mockResolvedValue([]) };
    const photo = {
        execute: vi.fn(({ url }: { url: string }) =>
            url.includes("broken")
                ? Promise.reject(new PhotoDownloadError(url, "HTTP 404"))
                : Promise.resolve({ id: "photo-1", setupId: SETUP_ID }),
        ),
    };
    const factory = new McpToolsFactory(
        {} as IngredientUseCases,
        match as unknown as MatchIngredientsUseCase,
        photo as unknown as AddSetupPhotoFromUrlUseCase,
        setups as unknown as SetupUseCases,
        {} as FetchTagsUseCase,
    );
    const server = factory.create(viewer);
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const client = new Client({ name: "test", version: "1" });
    await client.connect(clientSide);
    return { client, setups, match, photo };
};

describe("McpToolsFactory", () => {
    it("exposes the recipe-authoring tools, and nothing that reads the web for recipes", async () => {
        const { client } = await connect();
        const { tools } = await client.listTools();
        expect(tools.map((tool) => tool.name).sort()).toEqual([
            "add_setup_photo",
            "create_ingredient",
            "create_setup",
            "list_tags",
            "match_ingredients",
            "search_ingredients",
        ]);
        expect(client.getInstructions()).toContain("match_ingredients");
    });

    it("creates a setup as the viewer, from a POST /api/setups body", async () => {
        const { client, setups } = await connect();
        const result = await client.callTool({
            name: "create_setup",
            arguments: {
                setup: {
                    name: "pancakes",
                    label: "Pancakes",
                    cookingDuration: 10,
                    heatingDuration: 10,
                    capacity: 4,
                    tagNames: [],
                    ingredients: [],
                },
            },
        });
        expect(result.isError).toBeFalsy();
        expect(result.structuredContent).toMatchObject({ id: SETUP_ID });
        expect(setups.create).toHaveBeenCalledWith(
            viewer,
            expect.objectContaining({ label: "Pancakes" }),
        );
    });

    it("refuses a setup that is not a valid body", async () => {
        const { client, setups } = await connect();
        const result = await client.callTool({
            name: "create_setup",
            arguments: { setup: { label: "" } },
        });
        expect(result.isError).toBe(true);
        expect(setups.create).not.toHaveBeenCalled();
    });

    it("matches ingredient names", async () => {
        const { client, match } = await connect();
        await client.callTool({
            name: "match_ingredients",
            arguments: { names: ["neutral oil"] },
        });
        expect(match.execute).toHaveBeenCalledWith({
            names: ["neutral oil"],
            limit: 5,
        });
    });

    it("adds a photo as the viewer, and reports a failed download as a tool error", async () => {
        const { client, photo } = await connect();
        const ok = await client.callTool({
            name: "add_setup_photo",
            arguments: { setupId: SETUP_ID, url: "https://example.com/a.jpg" },
        });
        expect(ok.isError).toBeFalsy();
        expect(photo.execute).toHaveBeenCalledWith({
            viewer,
            setupId: SETUP_ID,
            url: "https://example.com/a.jpg",
        });

        const failed = await client.callTool({
            name: "add_setup_photo",
            arguments: {
                setupId: SETUP_ID,
                url: "https://example.com/broken.jpg",
            },
        });
        expect(failed.isError).toBe(true);
        expect(JSON.stringify(failed.content)).toContain("PhotoDownloadFailed");
    });
});
