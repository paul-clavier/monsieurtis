import { ForbiddenError } from "@/utils/errors";
import type { Request } from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isIPv6 } from "node:net";

/**
 * Who asks, as a hash that changes every day: enough to count, not to know who.
 *
 * Only our edge knows the address of a visitor, and proves that it is ours with a
 * secret. A call that goes around it could say anything: it is refused.
 */
export function visitorOf(
    { headers, socket }: Pick<Request, "headers" | "socket">,
    edgeSecret: string | undefined,
    today = new Date().toISOString().slice(0, 10),
): string {
    let address = socket.remoteAddress ?? "";
    if (edgeSecret) {
        if (!isSame(String(headers["x-edge-secret"] ?? ""), edgeSecret)) {
            throw new ForbiddenError("Ask from the site.");
        }
        address = String(headers["x-visitor-address"] ?? "");
    }
    return hashOfDay(networkOf(address), edgeSecret, today);
}

export const hashOfDay = (
    who: string,
    secret = "laptop",
    today = new Date().toISOString().slice(0, 10),
): string =>
    createHmac("sha256", secret).update(`${today} ${who}`).digest("hex");

const isSame = (given: string, expected: string) =>
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected));

/** One home has 2^64 IPv6 addresses: they count as one visitor. */
export function networkOf(address: string): string {
    if (!isIPv6(address)) return address;
    const [start = "", end] = address.toLowerCase().split("::");
    const groups = start ? start.split(":") : [];
    if (end !== undefined) {
        const last = end ? end.split(":").length : 0;
        while (groups.length < 8 - last) groups.push("0");
    }
    return groups.slice(0, 4).join(":");
}
