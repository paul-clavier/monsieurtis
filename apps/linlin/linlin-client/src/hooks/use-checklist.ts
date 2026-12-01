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
 * Ticked items of a checklist, remembered in this browser only (a
 * convenience: losing it just unticks everything).
 */
export const useChecklist = (key: string) => {
    const [checked, setChecked] = useState<Set<string>>(
        () => new Set(read(key)),
    );

    const toggle = useCallback(
        (item: string, on: boolean) =>
            setChecked((current) => {
                const next = new Set(current);
                if (on) next.add(item);
                else next.delete(item);
                try {
                    localStorage.setItem(key, JSON.stringify([...next]));
                } catch {
                    // Not remembered; fine.
                }
                return next;
            }),
        [key],
    );

    return { checked, toggle };
};
