import type { Store } from "./store";

export const ARTEFACT_SCHEME = "kuma-artefact";

/**
 * An artefact is code a model wrote: it runs in a frame of its own origin,
 * without network, and reaches Kuma only for the data it saves.
 */
const POLICY = [
    "default-src 'none'",
    "script-src 'unsafe-inline' 'unsafe-eval'",
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
    "font-src data:",
    "media-src data: blob:",
    "form-action 'none'",
    "base-uri 'none'",
].join("; ");

const CLIENT = `<script>
(() => {
    const waiting = new Map();
    let next = 0;
    addEventListener("message", (event) => {
        if (event.source !== parent || !waiting.has(event.data?.kuma)) return;
        waiting.get(event.data.kuma)(event.data.value);
        waiting.delete(event.data.kuma);
    });
    const call = (method, value) => new Promise((resolve) => {
        waiting.set(++next, resolve);
        parent.postMessage({ kuma: next, method, value }, "*");
    });
    window.kuma = {
        getState: () => call("getState"),
        setState: (value) => call("setState", JSON.parse(JSON.stringify(value))),
    };
})();
</script>`;

export const artefactPage = (html: string): string => {
    const head = /<head[^>]*>/i.exec(html);
    if (head) {
        const end = head.index + head[0].length;
        return html.slice(0, end) + CLIENT + html.slice(end);
    }
    const doctype = /^\s*<!doctype[^>]*>/i.exec(html)?.[0] ?? "";
    return `${doctype || "<!doctype html>"}${CLIENT}${html.slice(doctype.length)}`;
};

export const serveArtefact = (store: Store, url: string): Response => {
    const artefact = store.artefact(new URL(url).hostname);
    return artefact
        ? new Response(artefactPage(artefact.html), {
              headers: {
                  "Content-Type": "text/html; charset=utf-8",
                  "Content-Security-Policy": POLICY,
                  "Cache-Control": "no-store",
              },
          })
        : new Response("Not found", { status: 404 });
};
