/**
 * The Light profile loads nothing by itself: the user loads a connector or a
 * skill for the session by writing its name, `@files` or `/plan`.
 */
import type { Connector, Skill } from "./types";

export const DEFAULT_PROFILE = "default";
export const LIGHT_PROFILE = "light";
/** All that Default has, without ever asking the user to allow a call. */
export const AUTO_PROFILE = "auto";

/** Those Kuma comes with: they can be changed, not deleted. */
export const isBuiltIn = (profileId: string): boolean =>
    [DEFAULT_PROFILE, LIGHT_PROFILE, AUTO_PROFILE].includes(profileId);

/** What a profile remembers is loaded like a connector. */
export const MEMORY = "memory";

/** How a connector is written after the `@`. */
export const mentionOf = ({ id, name }: Pick<Connector, "id" | "name">) =>
    name
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || id;

/** Not in an email address, nor in a path. */
const MENTION = /(?<![\w@~/.:-])([@/])([a-z0-9][a-z0-9-]*)(?![\w@/-]|\.\w)/gi;

/**
 * What a text of the user's loads: ids of connectors, `memory`, and skills with
 * their `/` in front.
 */
export const mentionsIn = (
    text: string,
    known: {
        connectors: Pick<Connector, "id" | "name">[];
        skills: Pick<Skill, "name">[];
    },
): string[] => {
    const found = new Set<string>();
    for (const [, sign, written] of text.matchAll(MENTION)) {
        const name = written!.toLowerCase();
        if (sign === "/") {
            if (known.skills.some((s) => s.name === name))
                found.add(`/${name}`);
            continue;
        }
        if (name === MEMORY) found.add(MEMORY);
        for (const connector of known.connectors)
            if (mentionOf(connector) === name) found.add(connector.id);
    }
    return [...found];
};
