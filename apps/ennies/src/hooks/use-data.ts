import { useEffect, useState } from "react";

const known = new Map<string, Promise<unknown>>();

/** A file of public/data, asked for once. */
const load = (name: string): Promise<unknown> => {
    const asked = known.get(name);
    if (asked) return asked;
    const file = fetch(`/data/${name}.json`).then((response) => {
        // The site answers a page, not a 404, for a file it doesn't have.
        if (
            !response.ok ||
            !response.headers.get("content-type")?.includes("json")
        )
            throw new Error("Ce texte est introuvable.");
        return response.json() as Promise<unknown>;
    });
    known.set(name, file);
    // It may work the next time.
    file.catch(() => known.delete(name));
    return file;
};

export type Loaded<T> = { data: T } | { error: string } | null;

/** Several files at once. None if there are no names. */
export const useFiles = <T>(names: string[]): Loaded<T[]> => {
    const key = names.join(" ");
    const [state, setState] = useState<{ key: string; result: Loaded<T[]> }>({
        key,
        result: null,
    });
    useEffect(() => {
        let current = true;
        const done = (result: Loaded<T[]>) =>
            current && setState({ key, result });
        Promise.all(key.split(" ").filter(Boolean).map(load))
            .then((data) => done({ data: data as T[] }))
            .catch((error: Error) => done({ error: error.message }));
        return () => void (current = false);
    }, [key]);
    return state.key === key ? state.result : null;
};

export const useData = <T>(name: string): Loaded<T> => {
    const files = useFiles<T>([name]);
    return files && "data" in files ? { data: files.data[0]! } : files;
};
