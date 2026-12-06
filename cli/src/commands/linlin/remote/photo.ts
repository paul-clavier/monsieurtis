import { accessToken, NotSignedInError, refresh } from "./auth";
import { LINLIN_URL } from "./mcp";

/** linlin-server's limit (`MAX_PHOTO_BYTES`) and accepted types. */
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
]);

const download = async (
    url: string,
): Promise<{ bytes: ArrayBuffer; type: string; name: string }> => {
    if (!url.startsWith("https://"))
        throw new Error(`not an https link: ${url}`);
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`the photo answered ${res.status}: ${url}`);
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim();
    if (!PHOTO_TYPES.has(type)) {
        throw new Error(
            `not a photo Linlin takes (${type || "no type"}): ${url}`,
        );
    }
    const length = Number(res.headers.get("content-length") ?? 0);
    if (length > MAX_PHOTO_BYTES) throw new Error(`photo over 10 MB: ${url}`);
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > MAX_PHOTO_BYTES) {
        throw new Error(`photo over 10 MB: ${url}`);
    }
    const name = decodeURIComponent(
        new URL(url).pathname.split("/").pop() || "photo",
    );
    return { bytes, type, name };
};

/**
 * Downloads a photo and adds it to a setup through the REST API
 * (`POST /api/setups/:id/photos`). Tries each link in turn, so a page's
 * smaller sizes are a fallback for one that is too big or gone.
 */
export const addPhoto = async (
    setupId: string,
    urls: string[],
): Promise<{ url: string }> => {
    let lastError: unknown = new Error("no photo link");
    for (const url of urls) {
        let photo;
        try {
            photo = await download(url);
        } catch (e) {
            lastError = e;
            continue;
        }
        const upload = (token: string) => {
            const form = new FormData();
            form.append(
                "file",
                new Blob([photo.bytes], { type: photo.type }),
                photo.name,
            );
            return fetch(`${LINLIN_URL}/api/setups/${setupId}/photos`, {
                method: "POST",
                headers: { authorization: `Bearer ${token}` },
                body: form,
            });
        };
        let res = await upload(await accessToken());
        if (res.status === 401) res = await upload(await refresh());
        if (res.status === 401) throw new NotSignedInError("session rejected");
        if (!res.ok) {
            const body = (await res.json().catch(() => ({}))) as {
                message?: string;
            };
            throw new Error(
                `linlin refused the photo (${res.status}${body.message ? `: ${body.message}` : ""})`,
            );
        }
        return { url };
    }
    throw lastError;
};

/** A setup id from an id or a linlin setup link. */
export const setupIdFrom = (value: string): string | null =>
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(
        value,
    )?.[0] ?? null;
