import { useEffect, useState } from "react";

export type Loaded<T> = { data: T } | { error: string } | null;

export const useData = <T>(name: string): Loaded<T> => {
    const [state, setState] = useState<{ name: string; result: Loaded<T> }>({
        name,
        result: null,
    });
    useEffect(() => {
        let current = true;
        const done = (result: Loaded<T>) =>
            current && setState({ name, result });
        fetch(`/data/${name}.json`)
            .then((response) => {
                // The site answers a page, not a 404, for a file it doesn't have.
                if (
                    !response.ok ||
                    !response.headers.get("content-type")?.includes("json")
                )
                    throw new Error("Ce dossier n’existe pas.");
                return response.json() as Promise<T>;
            })
            .then((data) => done({ data }))
            .catch((error: Error) => done({ error: error.message }));
        return () => void (current = false);
    }, [name]);
    return state.name === name ? state.result : null;
};
