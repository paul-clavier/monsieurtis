import { RECIPE_IMPORT_HOSTS } from "@/app.constants";
import type { Recipe } from "@/domain/recipe-import/recipe-import.entity";
import {
    RecipeHostNotAllowedError,
    RecipeImportError,
} from "@/domain/recipe-import/recipe-import.error";
import type { RecipeSourceClient } from "@/domain/recipe-import/recipe-source.client";
import { Injectable } from "@nestjs/common";
import { parseRecipePage } from "./recipe-page.parser";

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;

/**
 * Fetches recipe pages over HTTPS from the allowed hosts only. Redirects are
 * followed by hand so each hop is checked against the allowlist too.
 */
@Injectable()
export class WebRecipeSourceClient implements RecipeSourceClient {
    async fetchRecipe(url: string): Promise<Recipe> {
        const html = await this.fetchPage(url);
        const recipe = parseRecipePage(html, url);
        if (!recipe) throw new RecipeImportError(url, "no recipe on the page");
        return recipe;
    }

    private assertAllowed(url: string): URL {
        let parsed: URL;
        try {
            parsed = new URL(url);
        } catch {
            throw new RecipeImportError(url, "not a URL");
        }
        if (
            parsed.protocol !== "https:" ||
            !RECIPE_IMPORT_HOSTS.includes(parsed.hostname)
        ) {
            throw new RecipeHostNotAllowedError(
                parsed.hostname,
                RECIPE_IMPORT_HOSTS,
            );
        }
        return parsed;
    }

    private async fetchPage(url: string): Promise<string> {
        let next = this.assertAllowed(url);
        for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
            let response: Response;
            try {
                response = await fetch(next, {
                    redirect: "manual",
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                    headers: {
                        Accept: "text/html",
                        "User-Agent": "Linlin recipe importer",
                    },
                });
            } catch (error) {
                throw new RecipeImportError(url, String(error));
            }
            const location = response.headers.get("location");
            if (response.status >= 300 && response.status < 400 && location) {
                next = this.assertAllowed(new URL(location, next).toString());
                continue;
            }
            if (!response.ok) {
                throw new RecipeImportError(url, `HTTP ${response.status}`);
            }
            const body = await response.arrayBuffer();
            if (body.byteLength > MAX_BYTES) {
                throw new RecipeImportError(url, "page too large");
            }
            return new TextDecoder().decode(body);
        }
        throw new RecipeImportError(url, "too many redirects");
    }
}
