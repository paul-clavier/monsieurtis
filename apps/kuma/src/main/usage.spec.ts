import { afterEach, describe, expect, it, vi } from "vitest";
import { claudeUsage } from "./claude-account";
import { groqDuration, groqLimits } from "./groq-account";
import { keptFor } from "./kept";
import { readSpending } from "./modal";
import { openrouterUsage } from "./openrouter-account";

afterEach(() => vi.useRealTimers());

describe("Claude Code", () => {
    const resets_at = "2026-12-26T02:40:00+00:00";

    it("gives the limits of the plan", () => {
        const { limits } = claudeUsage({
            rate_limits: {
                five_hour: { utilization: 8, resets_at },
                limits: [
                    { kind: "session", percent: 8, resets_at },
                    { kind: "weekly_all", percent: 5, resets_at },
                    {
                        kind: "weekly_scoped",
                        percent: 1,
                        resets_at,
                        scope: { model: { display_name: "Opus" } },
                    },
                    { kind: "something_new", percent: 50 },
                ],
            },
        });
        expect(limits.map((l) => [l.name, l.percent])).toEqual([
            ["5-hour limit", 8],
            ["Weekly, all models", 5],
            ["Weekly, Opus", 1],
        ]);
        expect(limits[0]!.resetsAt).toBe(Date.parse(resets_at));
    });

    it("reads an answer without the list, or without any limit", () => {
        const { limits } = claudeUsage({
            rate_limits: { five_hour: { utilization: 42 }, seven_day: null },
        });
        expect(limits).toMatchObject([{ percent: 42, resetsAt: null }]);
        expect(claudeUsage({ rate_limits: null }).limits).toEqual([]);
    });
});

describe("Groq", () => {
    it("reads how long is left", () => {
        expect(groqDuration("2m59.56s")).toBeCloseTo(179_560);
        expect(groqDuration("7.66s")).toBeCloseTo(7660);
        expect(groqDuration("1h2m")).toBe(3_720_000);
        expect(groqDuration("120ms")).toBe(120);
    });

    it("says what an answer's headers say", () => {
        const headers = new Headers({
            "x-ratelimit-limit-requests": "1000",
            "x-ratelimit-remaining-requests": "750",
            "x-ratelimit-reset-requests": "1h",
            "x-ratelimit-limit-tokens": "8000",
            "x-ratelimit-remaining-tokens": "0",
            "x-ratelimit-reset-tokens": "60s",
        });
        expect(groqLimits(headers, 0)).toEqual([
            {
                name: "Requests today",
                percent: 25,
                detail: "250 of 1,000",
                resetsAt: 3_600_000,
            },
            {
                name: "Tokens this minute",
                percent: 100,
                detail: "8,000 of 8,000",
                resetsAt: 60_000,
            },
        ]);
        expect(groqLimits(new Headers())).toEqual([]);
    });
});

describe("OpenRouter", () => {
    it("counts the free requests until midnight UTC", () => {
        const usage = openrouterUsage(
            {
                limit: null,
                usage_monthly: 0,
                free_model_daily_requests: { used: 12, limit: 50 },
            },
            new Date("2026-12-31T22:00:00Z"),
        );
        expect(usage).toEqual({
            limits: [
                {
                    name: "Free requests today",
                    percent: 24,
                    detail: "12 of 50",
                    resetsAt: Date.parse("2027-01-01T00:00:00Z"),
                },
            ],
            facts: [],
        });
    });

    it("says what was spent, when something was", () => {
        const { limits, facts } = openrouterUsage({
            limit: 10,
            limit_remaining: 7.5,
            usage_daily: 0.001,
            usage_weekly: 1,
            usage_monthly: 2.5,
        });
        expect(limits).toMatchObject([
            { percent: 25, detail: "$2.50 of $10.00" },
        ]);
        expect(facts.map((f) => f.value)).toEqual([
            "$0.0010",
            "$1.00",
            "$2.50",
        ]);
    });
});

describe("Modal", () => {
    const summary = `Installed 40 packages in 90ms
{
  "metered_cost": "0.04002672",
  "billed_cost": "0E-8"
}`;

    it("tells Kuma's share from the account's", () => {
        const report = JSON.stringify([
            { description: "kuma", cost: "0.03" },
            { description: "hello-world", cost: "0.001" },
            { description: "kuma", cost: "0.002" },
        ]);
        const spent = readSpending(summary, report);
        expect(spent.kuma).toBeCloseTo(0.032);
        expect(spent.account).toBeCloseTo(0.04002672);
        expect(spent.billed).toBe(0);
    });

    it("does without the report", () => {
        expect(readSpending(summary, null).kuma).toBeNull();
        expect(readSpending(summary, "[]").kuma).toBe(0);
    });
});

describe("keptFor", () => {
    it("asks again for another key, after a while, and after a failure", async () => {
        vi.useFakeTimers();
        const ask = vi.fn((key: string) =>
            key === "bad"
                ? Promise.reject(new Error("No"))
                : Promise.resolve(key),
        );
        const kept = keptFor(1000, ask);
        await kept("a");
        await kept("a");
        expect(ask).toHaveBeenCalledTimes(1);
        await kept("b");
        expect(ask).toHaveBeenCalledTimes(2);
        vi.advanceTimersByTime(1000);
        await kept("b");
        expect(ask).toHaveBeenCalledTimes(3);
        await expect(kept("bad")).rejects.toThrow();
        await expect(kept("bad")).rejects.toThrow();
        expect(ask).toHaveBeenCalledTimes(5);
    });
});
