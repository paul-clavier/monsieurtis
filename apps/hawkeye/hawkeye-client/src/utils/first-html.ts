import type { QueryClient } from "@tanstack/react-query";

/** Between two queries, when one waits for the other. */
const SETTLED_MS = 150;
const LONGEST_MS = 8_000;

/**
 * The edge already wrote the content of the page: it stays until the page has
 * loaded its own, rather than give way to "Loading…".
 */
export function keepFirstHtml(app: HTMLElement, queries: QueryClient): void {
    const first = app.querySelector(".first-html");
    // Only text: there is nothing to keep.
    if (!first?.querySelector("table, ol, ul")) return;
    app.before(first);
    app.hidden = true;

    const cache = queries.getQueryCache();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
        unsubscribe();
        clearTimeout(timer);
        clearTimeout(limit);
        first.remove();
        app.hidden = false;
    };
    const check = () => {
        clearTimeout(timer);
        const hasStarted = cache.getAll().length > 0;
        if (hasStarted && queries.isFetching() === 0) {
            timer = setTimeout(show, SETTLED_MS);
        }
    };
    const unsubscribe = cache.subscribe(check);
    const limit = setTimeout(show, LONGEST_MS);
}
