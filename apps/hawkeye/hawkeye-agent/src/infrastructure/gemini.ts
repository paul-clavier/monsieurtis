import type { Api, Model, Models } from "@earendil-works/pi-ai";
import { createModels } from "@earendil-works/pi-ai";
import { googleProvider } from "@earendil-works/pi-ai/providers/google";

/** It reads its key from `GEMINI_API_KEY`. */
export function createGemini(id: string): {
    models: Models;
    model: Model<Api>;
} {
    const models = createModels();
    models.setProvider(googleProvider());
    const model = models.getModel("google", id);
    if (!model) throw new Error(`Google has no model ${id}`);
    return { models, model };
}
