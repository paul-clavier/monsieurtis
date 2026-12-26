import { expect, it } from "vitest";
import {
    describeCron,
    parseSchedule,
    readableError,
    shortPath,
    toCron,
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
    expect(readableError("Folder not found")).toBe("Folder not found");
});
