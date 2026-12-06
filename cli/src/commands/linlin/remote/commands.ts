import type { Command } from "../../../command";
import { error, info } from "../../../utils/log";
import { login, logout, NotSignedInError, TOKEN_FILE } from "./auth";
import { callTool, ToolError } from "./mcp";
import { addPhoto, setupIdFrom } from "./photo";

/** Runs a command body and turns its failures into a message. */
const guarded =
    (body: (args: string[]) => Promise<number>) =>
    async (args: string[]): Promise<number> => {
        try {
            return await body(args);
        } catch (e) {
            error(
                e instanceof NotSignedInError || e instanceof ToolError
                    ? e.message
                    : `failed: ${e instanceof Error ? e.message : String(e)}`,
            );
            return 1;
        }
    };

const copyToClipboard = async (text: string): Promise<boolean> => {
    const cmd =
        process.platform === "darwin"
            ? ["pbcopy"]
            : process.platform === "win32"
              ? ["clip"]
              : ["xclip", "-selection", "clipboard"];
    try {
        const proc = Bun.spawn(cmd, { stdin: "pipe", stderr: "ignore" });
        void proc.stdin.write(text);
        await proc.stdin.end();
        return (await proc.exited) === 0;
    } catch {
        return false;
    }
};

export const remoteLogin: Command = {
    name: "login",
    description: "Sign in to linlin.monsieurtis.com (browser), keep the token",
    run: guarded(async () => {
        await login();
        info(`signed in. Token kept in ${TOKEN_FILE}`);
        return 0;
    }),
};

export const remoteLogout: Command = {
    name: "logout",
    description: "Forget the linlin.monsieurtis.com token",
    run: guarded(async () => {
        await logout();
        info("signed out");
        return 0;
    }),
};

/**
 * `tis linlin recipe <url>`: reads a recipe page through linlin (ingredients
 * matched to the catalog) and copies it, with the tag list, for the
 * "Import a recipe" artifact.
 */
export const remoteRecipe: Command = {
    name: "recipe",
    description:
        "Read a julescooking.com recipe through linlin and copy it for the import artifact",
    run: guarded(async (args) => {
        const url = args.find((arg) => !arg.startsWith("-"));
        if (!url) {
            error("usage: tis linlin recipe <recipe url> [--print]");
            return 1;
        }
        const recipe = await callTool<object>("import_recipe", { url });
        const { tags } = await callTool<{ tags: string[] }>("list_tags", {});
        const json = JSON.stringify({ linlinRecipe: 1, recipe, tags });
        if (!args.includes("--print") && (await copyToClipboard(json))) {
            info("recipe copied. Paste it in the Import a recipe artifact.");
        } else {
            console.log(json);
        }
        return 0;
    }),
};

interface PushIngredient {
    ingredientId?: string;
    newIngredient?: {
        label: string;
        labelFr?: string | null;
        defaultUnit?: string | null;
    };
    quantity: number;
    unit: string;
}

interface PushInput {
    /** The recipe's photo links, the one to use first. */
    photoUrls?: string[];
    setup: Record<string, unknown> & {
        label: string;
        ingredients: PushIngredient[];
    };
}

const readInput = async (args: string[]): Promise<PushInput> => {
    const file = args.find((arg) => !arg.startsWith("-"));
    const text = file ? await Bun.file(file).text() : await Bun.stdin.text();
    if (!text.trim()) {
        throw new Error(
            "no setup given: paste the command the artifact gives you",
        );
    }
    const input = JSON.parse(text) as PushInput;
    if (!input?.setup || !Array.isArray(input.setup.ingredients)) {
        throw new Error("this is not a setup from the import artifact");
    }
    return input;
};

/**
 * `tis linlin push [file]`: saves a setup drafted in the "Import a recipe"
 * artifact (JSON on stdin, or a file). Ingredients marked new are added to
 * the catalog first.
 */
export const remotePush: Command = {
    name: "push",
    description: "Save a setup from the import artifact (JSON on stdin)",
    run: guarded(async (args) => {
        const { setup, photoUrls = [] } = await readInput(args);
        const ingredients = [];
        for (const line of setup.ingredients) {
            let ingredientId = line.ingredientId;
            if (!ingredientId && line.newIngredient) {
                const made = await callTool<{
                    id: string;
                    label: string;
                    created: boolean;
                }>("create_ingredient", {
                    label: line.newIngredient.label,
                    labelFr: line.newIngredient.labelFr ?? null,
                    defaultUnit: line.newIngredient.defaultUnit ?? null,
                });
                info(
                    made.created
                        ? `added ${made.label} to the catalog`
                        : `${made.label} is already in the catalog`,
                );
                ingredientId = made.id;
            }
            if (!ingredientId) throw new Error("an ingredient has no id");
            ingredients.push({
                ingredientId,
                quantity: line.quantity,
                unit: line.unit,
            });
        }
        const saved = await callTool<{ id: string; url: string }>(
            "create_setup",
            { setup: { ...setup, ingredients } },
        );
        info(`saved "${setup.label}": ${saved.url}`);
        if (photoUrls.length > 0) {
            try {
                await addPhoto(saved.id, photoUrls);
                info("added the recipe's photo");
            } catch (e) {
                error(
                    `the setup is saved, but not its photo: ${e instanceof Error ? e.message : String(e)}`,
                );
                error(
                    `retry with: tis linlin photo ${saved.id} '${photoUrls[0]}'`,
                );
                return 1;
            }
        }
        return 0;
    }),
};

/** `tis linlin photo <setup> <image url>…`: adds a photo to a saved setup. */
export const remotePhoto: Command = {
    name: "photo",
    description:
        "Add a photo from the web to a saved setup (<setup id or link> <image url>)",
    run: guarded(async (args) => {
        const [setup, ...urls] = args;
        const setupId = setup ? setupIdFrom(setup) : null;
        if (!setupId || urls.length === 0) {
            error("usage: tis linlin photo <setup id or link> <image url>…");
            return 1;
        }
        await addPhoto(setupId, urls);
        info("photo added");
        return 0;
    }),
};
