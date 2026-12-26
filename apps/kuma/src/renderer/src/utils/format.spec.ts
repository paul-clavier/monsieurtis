import { expect, it } from "vitest";
import {
    describeCron,
    dollars,
    parseSchedule,
    readableError,
    resetTime,
    shortPath,
    toCron,
    tokens,
} from "./format";

it.each([
    "15 * * * *",
    "0 9 * * *",
    "30 8 * * 1-5",
    "5 18 * * 0",
    "*/5 * 1 * *",
    "*/15 * * * *",
    "*/7 * * * *",
    "0 7 1 * *",
    "0 7 31 * *",
    "0 7 1 * 1",
])("%s survives being edited", (cron) =>
    expect(toCron(parseSchedule(cron))).toBe(cron),
);

it("says a schedule in words", () => {
    expect(describeCron("30 8 * * 1-5")).toBe("Monday to Friday at 08:30");
    expect(describeCron("*/5 * 1 * *")).toBe("*/5 * 1 * *");
    expect(describeCron("*/15 * * * *")).toBe("Every 15 minutes");
    expect(describeCron("0 7 22 * *")).toBe("The 22nd of the month at 07:00");
    // Not in every month.
    expect(describeCron("0 7 31 * *")).toBe("0 7 31 * *");
});

it("shortens only the user's own folder", () => {
    expect(shortPath("/Users/ann/a", "/Users/ann")).toBe("~/a");
    expect(shortPath("/Users/anna/a", "/Users/ann")).toBe("/Users/anna/a");
});

it("takes an error's sentence out of its JSON", () => {
    expect(readableError('401: {"message":"Add your key"}')).toBe(
        "Add your key",
    );
    expect(readableError('429 {"error":{"message":"Slow down"}}')).toBe(
        "Slow down",
    );
    expect(
        readableError(
            '429: {"error":{"code":"subscription_sharing_usage_limit_exceeded"}}',
        ),
    ).toBe("ChatGPT usage limit reached");
    expect(
        readableError(
            '429: {"message":"Provider returned error","metadata":{"raw":"x is temporarily rate-limited upstream.","provider_name":"Decart"}}',
        ),
    ).toBe("Overloaded at Decart: try again, or another model");
    expect(
        readableError(
            '429: {"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED"}}',
        ),
    ).toBe("Gemini limit reached for this model: try later, or another model");
    expect(
        readableError(
            '413: {"message":"Request too large for model `x` on tokens per minute (TPM): Limit 8000, Requested 9000"}',
        ),
    ).toBe("This session is too long for your Groq plan: use another model");
    expect(readableError("Folder not found")).toBe("Folder not found");
});

it("says when a limit resets", () => {
    const minutes = (count: number) => resetTime(count * 60_000, 0);
    expect(minutes(0.5)).toBe("in a minute");
    expect(minutes(45)).toBe("in 45 min");
    expect(minutes(120)).toBe("in 2 h");
    expect(minutes(200)).toBe("in 3 h 20 min");
    expect(minutes(60 * 24 * 3)).not.toContain("in ");
});

it("writes tokens and small amounts", () => {
    expect(tokens(1_234_567)).toBe("1.2M");
    expect(dollars(0)).toBe("$0.00");
    expect(dollars(0.004)).toBe("< $0.01");
    expect(dollars(1.5)).toBe("$1.50");
});
