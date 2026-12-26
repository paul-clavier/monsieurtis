import { mentionOf } from "#shared/mentions";
import type { Connector } from "#shared/types";

/** `name`, or the first number after it that no connector has. */
export const freeName = (
    name: string,
    connectors: Pick<Connector, "id" | "name">[],
): string => {
    const used = new Set(connectors.map(mentionOf));
    const isFree = (it: string) => !used.has(mentionOf({ id: "", name: it }));
    if (isFree(name)) return name;
    let number = 2;
    while (!isFree(`${name} ${number}`)) number++;
    return `${name} ${number}`;
};
