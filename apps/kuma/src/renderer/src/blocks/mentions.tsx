import { useApi } from "#/api";
import { LIGHT_PROFILE, MEMORY, mentionOf } from "#shared/mentions";
import { cn } from "@monsieurtis/ui/lib/utils";
import type { KeyboardEvent, RefObject } from "react";
import { useState } from "react";

const MAX_SUGGESTIONS = 6;

/** What is being typed, just before the caret. */
const TYPED = /(?:^|\s)([/@])([a-z0-9-]*)$/i;

/** Suggests what can be called by its name: `/skill`, and `@tool` in Light. */
export const useMentions = ({
    profileId,
    text,
    setText,
    field,
    below = false,
}: {
    profileId: string;
    text: string;
    setText: (text: string) => void;
    field: RefObject<HTMLTextAreaElement | null>;
    /** Where there is more room for the list. */
    below?: boolean;
}) => {
    const { data: skills = [] } = useApi("listSkills");
    const { data: connectors = [] } = useApi("listConnectors");
    const [caret, setCaret] = useState(text.length);
    const isLight = profileId === LIGHT_PROFILE;

    const [, sign, written = ""] = TYPED.exec(text.slice(0, caret)) ?? [];
    const names =
        sign === "/"
            ? skills
            : sign === "@" && isLight
              ? [
                    ...connectors.map((connector) => ({
                        name: mentionOf(connector),
                        description: connector.description,
                    })),
                    {
                        name: MEMORY,
                        description: "What this profile remembers of you",
                    },
                ]
              : [];
    const suggestions = names
        .filter(({ name }) => name.startsWith(written.toLowerCase()))
        .slice(0, MAX_SUGGESTIONS)
        .map(({ name, description }) => ({
            label: `${sign}${name}`,
            description,
        }));

    const pick = (label: string) => {
        const start = caret - written.length - 1;
        const next = `${text.slice(0, start)}${label} `;
        setText(next + text.slice(caret).trimStart());
        setCaret(next.length);
        // Once the field has the new text.
        requestAnimationFrame(() => {
            field.current?.focus();
            field.current?.setSelectionRange(next.length, next.length);
        });
    };

    return {
        hint: isLight ? "@ loads a tool, / a skill" : null,
        /** For the field: follows the caret. */
        onSelect: () => setCaret(field.current?.selectionStart ?? text.length),
        /** Whether the key was for the suggestions. */
        onKeyDown: (e: KeyboardEvent): boolean => {
            const first = suggestions[0]?.label;
            const finishes =
                e.key === "Tab" ||
                (e.key === "Enter" &&
                    !e.shiftKey &&
                    // All of it is typed: it is sent.
                    !suggestions.some((s) => s.label === `${sign}${written}`));
            if (!first || !finishes) return false;
            e.preventDefault();
            pick(first);
            return true;
        },
        list: suggestions.length > 0 && (
            <div
                className={cn(
                    "absolute z-10 w-full rounded-xl border bg-popover p-1 shadow-lg",
                    below ? "top-full mt-2" : "bottom-full mb-2",
                )}
            >
                {suggestions.map(({ label, description }) => (
                    <button
                        key={label}
                        type="button"
                        className="flex w-full gap-2 rounded-lg px-3 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
                        onClick={() => pick(label)}
                    >
                        <span className="shrink-0 font-medium">{label}</span>
                        <span className="truncate text-muted-foreground">
                            {description}
                        </span>
                    </button>
                ))}
            </div>
        ),
    };
};
