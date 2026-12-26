/** The keys that the user enters in Settings and Connectors. Kuma ships with none. */
import type { KeyName, KeyPair } from "#shared/types";
import type { Store } from "./store";

/** Where the store keeps it, encrypted. */
export const MODAL_TOKEN = "modal:token";

export const modalToken = (store: Pick<Store, "secret">): KeyPair | null => {
    const kept = store.secret(MODAL_TOKEN);
    return kept ? (JSON.parse(kept) as KeyPair) : null;
};

/** What a key looks like, to tell a wrong paste before it is used. */
const SHAPES: Record<
    KeyName,
    { id: RegExp | null; secret: RegExp; error: string }
> = {
    openrouter: {
        id: null,
        secret: /^sk-or-\S+$/,
        error: "An OpenRouter key starts with sk-or-",
    },
    gemini: {
        id: null,
        // Google has changed what its keys look like: it's asked instead.
        secret: /^(?!sk-|ak-|as-|GOCSPX-)[\w.-]{20,}$/,
        error: "This isn't a Gemini key: copy it from Google AI Studio",
    },
    groq: {
        id: null,
        secret: /^gsk_\S+$/,
        error: "A Groq key starts with gsk_",
    },
    modal: {
        id: /^ak-\S+$/,
        secret: /^as-\S+$/,
        error: "A Modal token has an ID that starts with ak-, and a secret that starts with as-",
    },
    google: {
        id: /^\S+\.apps\.googleusercontent\.com$/,
        secret: /^\S+$/,
        error: "A Google client ID ends with .apps.googleusercontent.com, and comes with a secret",
    },
};

/** The key without the spaces around it. Throws when it can't be one. */
export const checkKey = (name: KeyName, key: KeyPair): KeyPair => {
    const id = key.id.trim();
    const secret = key.secret.trim();
    const shape = SHAPES[name];
    if (!shape.secret.test(secret) || (shape.id && !shape.id.test(id)))
        throw new Error(shape.error);
    return { id: shape.id ? id : "", secret };
};
