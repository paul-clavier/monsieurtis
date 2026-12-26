/**
 * Sends a call to the first route that matches it, or to the site's files.
 *
 * A path is exact, or ends with `/*` for all that is under it, or is `/*`.
 */
const matches = (path, pathname) =>
    path.endsWith("/*")
        ? pathname.startsWith(path.slice(0, -1))
        : pathname === path;

export const findRoute = (routes, { hostname, pathname }) =>
    routes.find(
        ({ hosts, paths }) =>
            (!hosts || hosts.includes(hostname)) &&
            paths.some((path) => matches(path, pathname)),
    );

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        const route = findRoute(env.ROUTES, url);
        if (!route)
            return env.ASSETS
                ? env.ASSETS.fetch(request)
                : new Response("Not found", { status: 404 });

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
