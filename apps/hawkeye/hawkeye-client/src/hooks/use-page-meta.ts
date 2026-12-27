import type { PageMeta } from "@monsieurtis/hawkeye-interfaces/domain/page-meta";
import { useEffect } from "react";

const set = (selector: string, attribute: string, value: string) =>
    document.head.querySelector(selector)?.setAttribute(attribute, value);

/** The title of the tab, and what search engines read. */
export function usePageMeta(meta: PageMeta | undefined): void {
    const { title, description, path } = meta ?? {};
    useEffect(() => {
        if (!title || !description || !path) return;
        const url = new URL(
            path,
            document.head.querySelector<HTMLLinkElement>(
                'link[rel="canonical"]',
            )?.href ?? window.location.href,
        ).href;
        document.title = title;
        set('meta[name="description"]', "content", description);
        set('meta[property="og:title"]', "content", title);
        set('meta[property="og:description"]', "content", description);
        set('meta[property="og:url"]', "content", url);
        set('link[rel="canonical"]', "href", url);
    }, [title, description, path]);
}
