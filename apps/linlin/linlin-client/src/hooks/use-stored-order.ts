import { useCallback, useState } from "react";

const read = (key: string): string[] => {
    try {
        const raw = localStorage.getItem(key);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed)
            ? parsed.filter((item): item is string => typeof item === "string")
            : [];
    } catch {
        return [];
    }
};

/**
 * `ids` in the remembered order: ids remembered first, in that order, then
 * the others (new ones) in their own order. Forgotten ids drop out.
 */
export const applyOrder = (ids: string[], remembered: string[]): string[] => {
    const known = new Set(ids);
    const kept = remembered.filter((id) => known.has(id));
    const placed = new Set(kept);
    return [...kept, ...ids.filter((id) => !placed.has(id))];
};

/**
 * An order of `ids` the viewer chose, remembered in this browser only (a
 * convenience: losing it brings back the default order).
 */
export const useStoredOrder = (key: string, ids: string[]) => {
    const [remembered, setRemembered] = useState<string[]>(() => read(key));
    const order = applyOrder(ids, remembered);

    const move = useCallback(
        (from: number, to: number) =>
            setRemembered((current) => {
                const next = applyOrder(ids, current);
                const [id] = next.splice(from, 1);
                if (id === undefined) return current;
                next.splice(to, 0, id);
                try {
                    localStorage.setItem(key, JSON.stringify(next));
                } catch {
                    // Not remembered; fine.
                }
                return next;
            }),
        [key, ids],
    );

    return { order, move };
};
