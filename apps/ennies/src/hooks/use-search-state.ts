import { useCallback, useSyncExternalStore } from "react";

const CHANGED = "ennies:navigate";

/** What is shown is in the address, so that a comparison can be shared. */
export const navigate = (to: string, replace = false): void => {
    window.history[replace ? "replaceState" : "pushState"](null, "", to);
    window.dispatchEvent(new Event(CHANGED));
};

const subscribe = (onChange: () => void) => {
    window.addEventListener("popstate", onChange);
    window.addEventListener(CHANGED, onChange);
    return () => {
        window.removeEventListener("popstate", onChange);
        window.removeEventListener(CHANGED, onChange);
    };
};

export const useLocation = (): URL => {
    const href = useSyncExternalStore(subscribe, () => window.location.href);
    return new URL(href);
};

export const useSetSearch = () =>
    useCallback((changes: Record<string, string | null>) => {
        const url = new URL(window.location.href);
        for (const [name, value] of Object.entries(changes))
            if (value === null || value === "") url.searchParams.delete(name);
            else url.searchParams.set(name, value);
        navigate(url.pathname + url.search, true);
    }, []);
