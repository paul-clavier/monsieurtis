/**
 * Sends a call to the first route that matches it, or to the site's files.
 *
 * A route with `strangers` only matches a visit with neither cookies nor a query:
 * someone who just arrives, so mostly crawlers.
 *
 * A route with `pages` answers with the site's index.html, that the service fills
 * for this path: its title, its description, and what it says.
 *
 * A path is exact, or ends with `/*` for all that is under it, or is `/*`.
 */
const matches = (path, pathname) =>
    path.endsWith("/*")
        ? pathname.startsWith(path.slice(0, -1))
        : pathname === path;

export const findRoute = (routes, { hostname, pathname, search }, hasCookies) =>
    routes.find(
        ({ hosts, paths, strangers }) =>
            (!hosts || hosts.includes(hostname)) &&
            (!strangers || (!hasCookies && !search)) &&
            paths.some((path) => matches(path, pathname)),
    );

/** Someone waits: the scripts of the site do without. */
const PATIENCE_MS = 800;
/** They read what they get, and don't come back: a service may have to start. */
const CRAWLER = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp/i;
const CRAWLER_PATIENCE_MS = 15_000;

/** What the service says of a page. Kept at the edge as long as it allows. */
async function describePage({ origin, pages }, pathname, context) {
    const address = `${origin}${pages}?path=${encodeURIComponent(pathname)}`;
    const cache = globalThis.caches?.default;
    const kept = await cache?.match(address);
    if (kept) return kept.json();
    const answer = await fetch(address);
    if (!answer.ok) return null;
    if (cache) context.waitUntil(cache.put(address, answer.clone()));
    return answer.json();
}

const within = (promise, milliseconds) => {
    let timer;
    const end = new Promise((resolve) => {
        timer = setTimeout(resolve, milliseconds, null);
    });
    return Promise.race([promise, end]).finally(() => clearTimeout(timer));
};

const setAttribute = (name, value) => ({
    element: (element) => element.setAttribute(name, value),
});

function fillPage(shell, page) {
    const { title, description, url, isIndexed, jsonLd, content } = page;
    const headers = new Headers(shell.headers);
    // Those of the empty page.
    for (const name of ["ETag", "Last-Modified", "Content-Length"]) {
        headers.delete(name);
    }
    const filled = new Response(shell.body, { status: page.status, headers });
    return new HTMLRewriter()
        .on("title", { element: (element) => element.setInnerContent(title) })
        .on('meta[name="description"]', setAttribute("content", description))
        .on('meta[property="og:title"]', setAttribute("content", title))
        .on(
            'meta[property="og:description"]',
            setAttribute("content", description),
        )
        .on('meta[property="og:url"]', setAttribute("content", url))
        .on('link[rel="canonical"]', setAttribute("href", url))
        .on("head", {
            element(element) {
                if (!isIndexed) {
                    element.append('<meta name="robots" content="noindex">', {
                        html: true,
                    });
                }
                if (jsonLd) {
                    element.append(
                        `<script type="application/ld+json">${jsonLd}</script>`,
                        { html: true },
                    );
                }
            },
        })
        .on("#app", {
            element: (element) =>
                element.setInnerContent(content, { html: true }),
        })
        .transform(filled);
}

async function answerPage(route, request, env, context) {
    const { pathname } = new URL(request.url);
    const described = describePage(route, pathname, context).catch((error) => {
        console.error(error);
        return null;
    });
    // Even too late for this visit, it is there for the next one.
    context.waitUntil(described);
    const isCrawler = CRAWLER.test(request.headers.get("User-Agent") ?? "");
    const [shell, page] = await Promise.all([
        // Not `If-None-Match`: the empty page doesn't change with its content.
        env.ASSETS.fetch(new Request(request.url, { method: request.method })),
        within(described, isCrawler ? CRAWLER_PATIENCE_MS : PATIENCE_MS),
    ]);
    return page && shell.ok ? fillPage(shell, page) : shell;
}

export default {
    async fetch(request, env, context) {
        const url = new URL(request.url);
        const route = findRoute(env.ROUTES, url, request.headers.has("Cookie"));
        if (!route)
            return env.ASSETS
                ? env.ASSETS.fetch(request)
                : new Response("Not found", { status: 404 });

        if (route.pages) return answerPage(route, request, env, context);

        if (route.redirect)
            return new Response(null, {
                status: 302,
                // The answer depends on the cookies: never kept.
                headers: {
                    Location: route.redirect,
                    "Cache-Control": "no-store",
                },
            });

        const headers = new Headers(request.headers);
        // Set here, whatever the caller sent.
        headers.delete("X-Edge-Secret");
        headers.set("X-Edge-Host", url.hostname);
        headers.set("X-Forwarded-Host", url.hostname);
        headers.set("X-Forwarded-Proto", "https");
        if (env.ORIGIN_SECRET) headers.set("X-Edge-Secret", env.ORIGIN_SECRET);

        return fetch(`${route.origin}${url.pathname}${url.search}`, {
            method: request.method,
            headers,
            body: request.body,
            // For the browser to follow, not us.
            redirect: "manual",
        });
    },
};
