import { describe, expect, it } from "vitest";
import { duration, logLine, parseDuration, table } from "./format";

// eslint-disable-next-line no-control-regex
const plain = (text: string) => text.replace(/\u001b\[\d+m/g, "");
const entry = { insertId: "1", timestamp: "2026-12-26T01:00:00Z" };

describe("parseDuration", () => {
    it("reads seconds to days", () => {
        expect(parseDuration("90m")).toBe(5_400_000);
        expect(parseDuration("2d")).toBe(172_800_000);
    });
    it("refuses the rest", () => {
        for (const text of ["", "1", "h", "1w", "-1h", "1h30m"])
            expect(parseDuration(text)).toBeNull();
    });
});

describe("duration", () => {
    it("keeps one unit", () => {
        expect(duration(45_000)).toBe("45s");
        expect(duration(12 * 60_000)).toBe("12m");
        expect(duration(5 * 3_600_000)).toBe("5h");
        expect(duration(3 * 86_400_000)).toBe("3d");
    });
});

describe("table", () => {
    it("lines columns up whatever their colors", () => {
        const [head, a, b] = table(
            ["NAME", "AGE"],
            [
                ["\u001b[32mlong-name\u001b[0m", "1s"],
                ["x", "2s"],
            ],
        )
            .split("\n")
            .map(plain);
        expect(head!.indexOf("AGE")).toBe(12);
        expect(a!.indexOf("1s")).toBe(12);
        expect(b!.indexOf("2s")).toBe(12);
    });
});

describe("logLine", () => {
    it("shows a request without its query, which can hold a code", () => {
        const line = logLine({
            ...entry,
            httpRequest: {
                requestMethod: "GET",
                requestUrl: "https://x.run.app/callback?code=secret",
                status: 200,
                latency: "0.0123s",
            },
        });
        expect(plain(line)).toMatch(/ 200 GET \/callback 12ms$/);
    });
    it("takes out what would drive the terminal", () => {
        const line = logLine({
            ...entry,
            textPayload: "a\u001b]0;title\u0007b\u001b[2Jc\rd",
        });
        expect(plain(line)).toMatch(/ a\]0;titleb\[2Jcd$/);
    });
    it("reads the usual shapes of JSON logs", () => {
        const line = (jsonPayload: Record<string, unknown>) =>
            plain(logLine({ ...entry, jsonPayload }));
        expect(line({ msg: "one" })).toMatch(/ one$/);
        expect(line({ message: "two" })).toMatch(/ two$/);
        expect(
            line({
                msg: "failed",
                error: { message: "Unauthorized", reason: "No session" },
                http_request: { method: "GET", path: "/whoami?flow=1" },
            }),
        ).toMatch(/ failed GET \/whoami No session$/);
        expect(line({ n: 3 })).toMatch(/ \{"n":3\}$/);
    });
});
