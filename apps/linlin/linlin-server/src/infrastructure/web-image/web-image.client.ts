import type {
    DownloadedImage,
    ImageDownloadClient,
} from "@/domain/setup-photo/image-download.client";
import {
    ACCEPTED_PHOTO_TYPES,
    PhotoDownloadError,
} from "@/domain/setup-photo/setup-photo.error";
import { Injectable } from "@nestjs/common";
import { lookup, type LookupAddress, type LookupOptions } from "node:dns";
import { request, type RequestOptions } from "node:https";
import { isIP } from "node:net";
import { isPublicAddress } from "./public-address";

const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

class Refused extends Error {}

/**
 * Resolves like `dns.lookup`, but refuses a host that resolves to anything
 * other than public addresses. The check runs at connect time, on the
 * addresses actually used, so DNS rebinding cannot slip a private one in.
 */
const publicLookup = ((
    hostname: string,
    options: LookupOptions,
    callback: (
        error: NodeJS.ErrnoException | null,
        address: string | LookupAddress[],
        family?: number,
    ) => void,
) => {
    lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error, []);
        if (
            addresses.length === 0 ||
            !addresses.every((a) => isPublicAddress(a.address))
        ) {
            return callback(
                new Refused(`${hostname} is not a public address`),
                [],
            );
        }
        if (options.all) return callback(null, addresses);
        const [first] = addresses;
        callback(null, first!.address, first!.family);
    });
}) as RequestOptions["lookup"];

const isAcceptedType = (type: string) =>
    (ACCEPTED_PHOTO_TYPES as readonly string[]).includes(type);

interface Hop {
    redirect?: string;
    image?: DownloadedImage;
}

/**
 * Downloads photos from public https URLs only: no other port, no
 * credentials, no private or loopback address (checked on every redirect and
 * at connect time), image types only, a size cap and a timeout.
 */
@Injectable()
export class WebImageDownloadClient implements ImageDownloadClient {
    async download(url: string, maxBytes: number): Promise<DownloadedImage> {
        let next = this.check(url, url);
        for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
            const result = await this.get(next, url, maxBytes);
            if (result.image) return result.image;
            next = this.check(new URL(result.redirect!, next).toString(), url);
        }
        throw new PhotoDownloadError(url, "too many redirects");
    }

    private check(target: string, url: string): URL {
        let parsed: URL;
        try {
            parsed = new URL(target);
        } catch {
            throw new PhotoDownloadError(url, "not a URL");
        }
        if (parsed.protocol !== "https:") {
            throw new PhotoDownloadError(url, "only https links are accepted");
        }
        if (parsed.port !== "" || parsed.username || parsed.password) {
            throw new PhotoDownloadError(
                url,
                "the link must be a plain https link",
            );
        }
        const host = parsed.hostname.replace(/^\[|\]$/g, "");
        if (
            isIP(host)
                ? !isPublicAddress(host)
                : host === "localhost" || host.endsWith(".localhost")
        ) {
            throw new PhotoDownloadError(url, "not a public address");
        }
        return parsed;
    }

    private get(target: URL, url: string, maxBytes: number): Promise<Hop> {
        return new Promise((resolve, reject) => {
            const fail = (reason: string) =>
                reject(new PhotoDownloadError(url, reason));
            const req = request(
                target,
                {
                    method: "GET",
                    lookup: publicLookup,
                    timeout: TIMEOUT_MS,
                    headers: {
                        Accept: ACCEPTED_PHOTO_TYPES.join(", "),
                        "User-Agent": "Linlin",
                    },
                },
                (res) => {
                    const status = res.statusCode ?? 0;
                    if (status >= 300 && status < 400 && res.headers.location) {
                        res.resume();
                        return resolve({ redirect: res.headers.location });
                    }
                    if (status !== 200) {
                        res.resume();
                        return fail(`HTTP ${status}`);
                    }
                    const contentType = (res.headers["content-type"] ?? "")
                        .split(";")[0]!
                        .trim()
                        .toLowerCase();
                    if (!isAcceptedType(contentType)) {
                        res.resume();
                        return fail(
                            `not a photo (${contentType || "no type"})`,
                        );
                    }
                    if (Number(res.headers["content-length"] ?? 0) > maxBytes) {
                        res.destroy();
                        return fail("larger than 10 MB");
                    }
                    const chunks: Buffer[] = [];
                    let size = 0;
                    res.on("data", (chunk: Buffer) => {
                        size += chunk.length;
                        if (size > maxBytes) {
                            res.destroy();
                            return fail("larger than 10 MB");
                        }
                        chunks.push(chunk);
                    });
                    res.on("end", () =>
                        resolve({
                            image: {
                                content: new Uint8Array(Buffer.concat(chunks)),
                                contentType,
                            },
                        }),
                    );
                    res.on("error", (error) => fail(error.message));
                },
            );
            req.on("timeout", () => req.destroy(new Error("timed out")));
            req.on("error", (error) =>
                fail(
                    error instanceof Refused
                        ? error.message
                        : `could not connect (${error.message})`,
                ),
            );
            req.end();
        });
    }
}
