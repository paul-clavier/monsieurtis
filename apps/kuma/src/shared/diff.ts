/** What an edit changes, line by line: "-" before, "+" after. */
const MAX_CELLS = 1_000_000;
/** Unchanged lines shown around a change. */
const AROUND = 3;

const linesOf = (text: string) =>
    text === "" ? [] : text.replace(/\n$/, "").split("\n");

export const diffLines = (before: string, after: string): string[] => {
    const a = linesOf(before);
    const b = linesOf(after);
    // Too long to compare: all of it goes, all of it comes.
    if (a.length * b.length > MAX_CELLS)
        return [...a.map((l) => `-${l}`), ...b.map((l) => `+${l}`)];
    // The longest part in common of what starts at each pair of lines.
    const common = Array.from(
        { length: a.length + 1 },
        () => new Uint32Array(b.length + 1),
    );
    for (let i = a.length - 1; i >= 0; i--)
        for (let j = b.length - 1; j >= 0; j--)
            common[i]![j] =
                a[i] === b[j]
                    ? common[i + 1]![j + 1]! + 1
                    : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    const lines: string[] = [];
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length)
        if (i < a.length && j < b.length && a[i] === b[j]) {
            lines.push(` ${a[i++]}`);
            j++;
        } else if (
            j >= b.length ||
            (i < a.length && common[i + 1]![j]! >= common[i]![j + 1]!)
        )
            lines.push(`-${a[i++]}`);
        else lines.push(`+${b[j++]}`);

    const near = lines.map((_, at) =>
        lines
            .slice(Math.max(0, at - AROUND), at + AROUND + 1)
            .some((l) => !l.startsWith(" ")),
    );
    return lines.flatMap((line, at) =>
        near[at] ? [line] : near[at - 1] || at === 0 ? ["@@"] : [],
    );
};

/** What a call of a file tool writes. Null: it isn't one, or isn't complete. */
export const diffOfCall = (
    name: string,
    args: Record<string, unknown>,
): string | null => {
    if (name === "write" && typeof args.content === "string")
        return diffLines("", args.content).join("\n");
    if (name !== "edit") return null;
    const edits = (Array.isArray(args.edits) ? args.edits : [args]) as ({
        oldText?: unknown;
        newText?: unknown;
    } | null)[];
    if (
        edits.length === 0 ||
        !edits.every(
            (e) =>
                typeof e?.oldText === "string" && typeof e.newText === "string",
        )
    )
        return null;
    return edits
        .map((e) =>
            diffLines(String(e?.oldText), String(e?.newText)).join("\n"),
        )
        .join("\n@@\n");
};
