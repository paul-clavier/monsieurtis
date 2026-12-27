/** Text that is already HTML. */
export class Html {
    constructor(readonly text: string) {}
}

type Value = Html | string | number | null | undefined | false | Value[];

const ESCAPED: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

const toText = (value: Value): string => {
    if (value === null || value === undefined || value === false) return "";
    if (value instanceof Html) return value.text;
    if (Array.isArray(value)) return value.map(toText).join("");
    return String(value).replace(/[&<>"']/g, (char) => ESCAPED[char]!);
};

/** Everything that is put in it is escaped, but what `html` made. */
export const html = (parts: TemplateStringsArray, ...values: Value[]): Html =>
    new Html(
        parts
            .map((part, i) => part.replace(/\s+/g, " ") + toText(values[i]))
            .join("")
            .trim(),
    );

/** For a `<script>`: nothing in it can close the tag. */
export const toScriptJson = (value: unknown): string =>
    JSON.stringify(value).replaceAll("<", "\\u003c");
