import type { ArtefactContent } from "#shared/types";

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
    // No frame of a `javascript:` address: see the preload script.
    "require-trusted-types-for 'script'",
    "trusted-types default",
    // Whatever frame it is shown in.
    "sandbox allow-scripts allow-forms allow-modals",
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

/** A page or a PDF. The window shows the other kinds itself. */
export const serveArtefact = async (
    find: (id: string) => Promise<ArtefactContent | null>,
    url: string,
): Promise<Response> => {
    const found = await find(new URL(url).hostname).catch(() => null);
    if (found?.kind === "pdf")
        return new Response(
            Buffer.from(found.content.replace(/^[^,]*,/, ""), "base64"),
            {
                headers: {
                    "Content-Type": "application/pdf",
                    "Cache-Control": "no-store",
                },
            },
        );
    return found?.kind !== "html"
        ? new Response("Not found", { status: 404 })
        : new Response(artefactPage(found.content), {
              headers: {
                  "Content-Type": "text/html; charset=utf-8",
                  "Content-Security-Policy": POLICY,
                  "Cache-Control": "no-store",
              },
          });
};
