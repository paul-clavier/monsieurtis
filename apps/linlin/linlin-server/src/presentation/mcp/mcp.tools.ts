import { CLIENT_SETUP_URL } from "@/app.constants";
import type { SignedInViewer } from "@/domain/auth/viewer";
import { slugify } from "@/domain/ingredient/ingredient-matching";
import { IngredientAlreadyExistsError } from "@/domain/ingredient/ingredient.error";
import { IngredientUseCases } from "@/domain/ingredient/ingredient.use-cases";
import { SetupUseCases } from "@/domain/setup/setup.use-cases";
import { AddSetupPhotoFromUrlUseCase } from "@/domain/use-cases/mutate/add-setup-photo-from-url.use-case";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { MatchIngredientsUseCase } from "@/domain/use-cases/query/match-ingredients.use-case";
import { DomainError } from "@/utils/errors";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { IngredientUnit } from "@monsieurtis/linlin-interfaces/dto/ingredient.dto";
import { SetupCreateBody } from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { Injectable } from "@nestjs/common";
import { z } from "zod";

const ok = (value: object): CallToolResult => ({
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value as Record<string, unknown>,
});

/** Domain errors come back as tool errors the caller can read and show. */
const run = async (work: () => Promise<object>): Promise<CallToolResult> => {
    try {
        return ok(await work());
    } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        return {
            isError: true,
            content: [
                {
                    type: "text",
                    text: JSON.stringify({
                        code: error.code,
                        message: error.message,
                        ...(error.details && { details: error.details }),
                    }),
                },
            ],
        };
    }
};

const INSTRUCTIONS = `Linlin keeps cooking setups (recipes): a title, timings, ingredients from a shared catalog, and a write-up in blocks.
To save a recipe as a setup:
1. match_ingredients with every ingredient name, to find the catalog ids. Use a match as is; check candidates; create_ingredient for what is missing.
2. list_tags, to reuse existing tags (new tag names are created).
3. create_setup with the setup, as the body of POST /api/setups.
4. add_setup_photo, if the recipe has a photo online.`;

/**
 * Builds the MCP server one request is served by, with its tools bound to
 * the signed-in viewer. Stateless: a server per request, nothing kept.
 */
@Injectable()
export class McpToolsFactory {
    constructor(
        private readonly ingredients: IngredientUseCases,
        private readonly matchIngredients: MatchIngredientsUseCase,
        private readonly addSetupPhotoFromUrl: AddSetupPhotoFromUrlUseCase,
        private readonly setups: SetupUseCases,
        private readonly fetchTags: FetchTagsUseCase,
    ) {}

    create(viewer: SignedInViewer): McpServer {
        const server = new McpServer(
            { name: "linlin", version: "2.0.0" },
            { instructions: INSTRUCTIONS },
        );

        server.registerTool(
            "match_ingredients",
            {
                title: "Match ingredients to the catalog",
                description:
                    "For each ingredient name (as a recipe writes it, English or French), returns the catalog ingredient with the same name as `match`, if any, and the closest ones as `candidates`, best first.",
                inputSchema: {
                    names: z.array(z.string().trim().min(1)).min(1).max(100),
                    limit: z.number().int().min(1).max(10).default(5),
                },
                annotations: { readOnlyHint: true },
            },
            ({ names, limit }) =>
                run(async () => ({
                    ingredients: await this.matchIngredients.execute({
                        names,
                        limit,
                    }),
                })),
        );

        server.registerTool(
            "search_ingredients",
            {
                title: "Search ingredients",
                description:
                    "Searches Linlin's ingredient catalog by name (English or French).",
                inputSchema: {
                    query: z.string().trim().min(1),
                    limit: z.number().int().min(1).max(50).default(10),
                },
                annotations: { readOnlyHint: true },
            },
            ({ query, limit }) =>
                run(async () => {
                    const found = await this.ingredients.getAll({
                        filters: [{ search: query }],
                        sort: { field: "label", direction: "ASC" },
                    });
                    return { ingredients: found.slice(0, limit) };
                }),
        );

        server.registerTool(
            "create_ingredient",
            {
                title: "Add an ingredient",
                description:
                    "Adds an ingredient to Linlin's shared catalog, labelled in English (and French if known). If one with the same name exists, returns it instead.",
                inputSchema: {
                    label: z.string().trim().min(1),
                    labelFr: z.string().trim().min(1).nullable().default(null),
                    defaultUnit: IngredientUnit.nullable().default(null),
                },
            },
            ({ label, labelFr, defaultUnit }) =>
                run(async () => {
                    const name = slugify(label);
                    try {
                        const id = await this.ingredients.create({
                            name,
                            label,
                            labelFr,
                            defaultUnit,
                            tagNames: [],
                        });
                        return { id, name, label, created: true };
                    } catch (error) {
                        if (!(error instanceof IngredientAlreadyExistsError)) {
                            throw error;
                        }
                        const [existing] = await this.ingredients.getAll({
                            filters: [{ name }],
                        });
                        if (!existing) throw error;
                        return {
                            id: existing.id,
                            name,
                            label: existing.label,
                            created: false,
                        };
                    }
                }),
        );

        server.registerTool(
            "list_tags",
            {
                title: "List tags",
                description: "Lists every tag a setup can be given.",
                inputSchema: {},
                annotations: { readOnlyHint: true },
            },
            () =>
                run(async () => {
                    const { tags } = await this.fetchTags.execute({
                        viewer,
                        scope: "all",
                    });
                    return { tags: tags.map((tag) => tag.name).sort() };
                }),
        );

        server.registerTool(
            "create_setup",
            {
                title: "Save a setup",
                description:
                    "Creates a setup owned by the signed-in user, private unless isPublic. Same body as POST /api/setups: ingredients are catalog ids (see match_ingredients, create_ingredient), new tag names are created, blocks are the write-up. Returns its id and link.",
                inputSchema: { setup: SetupCreateBody },
            },
            ({ setup }) =>
                run(async () => {
                    const id = await this.setups.create(viewer, setup);
                    return { id, url: CLIENT_SETUP_URL(id) };
                }),
        );

        server.registerTool(
            "add_setup_photo",
            {
                title: "Add a photo to a setup",
                description:
                    "Downloads a photo from a public https link (JPEG, PNG, WebP, GIF or AVIF, 10 MB at most) and adds it to a setup you own.",
                inputSchema: { setupId: z.uuid(), url: z.url() },
                annotations: { openWorldHint: true },
            },
            ({ setupId, url }) =>
                run(() =>
                    this.addSetupPhotoFromUrl.execute({
                        viewer,
                        setupId,
                        url,
                    }),
                ),
        );

        return server;
    }
}
