import { CLIENT_SETUP_URL } from "@/app.constants";
import type { SignedInViewer } from "@/domain/auth/viewer";
import { IngredientAlreadyExistsError } from "@/domain/ingredient/ingredient.error";
import { IngredientUseCases } from "@/domain/ingredient/ingredient.use-cases";
import { slugify } from "@/domain/recipe-import/ingredient-matching";
import { SetupUseCases } from "@/domain/setup/setup.use-cases";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { ImportRecipeUseCase } from "@/domain/use-cases/query/import-recipe.use-case";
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

/**
 * Builds the MCP server one request is served by, with its tools bound to
 * the signed-in viewer. Stateless: a server per request, nothing kept.
 */
@Injectable()
export class McpToolsFactory {
    constructor(
        private readonly importRecipe: ImportRecipeUseCase,
        private readonly ingredients: IngredientUseCases,
        private readonly setups: SetupUseCases,
        private readonly fetchTags: FetchTagsUseCase,
    ) {}

    create(viewer: SignedInViewer): McpServer {
        const server = new McpServer({ name: "linlin", version: "1.0.0" });

        server.registerTool(
            "import_recipe",
            {
                title: "Read a recipe page",
                description:
                    "Reads a recipe from a julescooking.com page and matches each ingredient line to Linlin's ingredient catalog. Saves nothing: use the result to draft a setup, then create_setup.",
                inputSchema: { url: z.url() },
                annotations: { readOnlyHint: true, openWorldHint: true },
            },
            ({ url }) => run(() => this.importRecipe.execute({ url })),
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
                    "Adds an ingredient to Linlin's shared catalog. If one with the same slug exists, returns it instead.",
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
                    "Creates a setup owned by the signed-in user, same body as POST /api/setups. Ingredients are catalog ids (see search_ingredients, create_ingredient). New tag names are created.",
                inputSchema: { setup: SetupCreateBody },
            },
            ({ setup }) =>
                run(async () => {
                    const id = await this.setups.create(viewer, setup);
                    return { id, url: CLIENT_SETUP_URL(id) };
                }),
        );

        return server;
    }
}
