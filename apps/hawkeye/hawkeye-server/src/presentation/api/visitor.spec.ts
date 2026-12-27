import type { Request } from "express";
import { describe, expect, it } from "vitest";
import { networkOf, visitorOf } from "./visitor";

const call = (headers: Record<string, string>) =>
    ({ headers, socket: { remoteAddress: "9.9.9.9" } }) as unknown as Request;

describe("visitorOf", () => {
    const secret = "s".repeat(48);
    it("only believes the address that our edge gives", () => {
        const address = { "x-visitor-address": "1.2.3.4" };
        expect(() => visitorOf(call(address), secret)).toThrow();
        expect(() =>
            visitorOf(call({ ...address, "x-edge-secret": "wrong" }), secret),
        ).toThrow();
        const visitor = visitorOf(
            call({ ...address, "x-edge-secret": secret }),
            secret,
            "2026-12-27",
        );
        expect(visitor).toMatch(/^[0-9a-f]{64}$/);
        // Another day, another name.
        expect(visitor).not.toBe(
            visitorOf(
                call({ ...address, "x-edge-secret": secret }),
                secret,
                "2026-12-28",
            ),
        );
    });
});

describe("networkOf", () => {
    it("counts one home once", () => {
        expect(networkOf("1.2.3.4")).toBe("1.2.3.4");
        expect(networkOf("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2");
        expect(networkOf("2001:db8:1:2::1")).toBe("2001:db8:1:2");
        expect(networkOf("2001:db8::1")).toBe("2001:db8:0:0");
        expect(networkOf("::1")).toBe("0:0:0:0");
    });
});
