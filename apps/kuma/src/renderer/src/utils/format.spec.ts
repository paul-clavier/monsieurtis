import { expect, it } from "vitest";
import { describeCron, parseSchedule, shortPath, toCron } from "./format";

it.each([
    "15 * * * *",
    "0 9 * * *",
    "30 8 * * 1-5",
    "5 18 * * 0",
    "*/5 * 1 * *",
])("%s survives being edited", (cron) =>
    expect(toCron(parseSchedule(cron))).toBe(cron),
);

it("says a schedule in words", () => {
    expect(describeCron("30 8 * * 1-5")).toBe("Monday to Friday at 08:30");
    expect(describeCron("*/5 * 1 * *")).toBe("*/5 * 1 * *");
});

it("shortens only the user's own folder", () => {
    expect(shortPath("/Users/ann/a", "/Users/ann")).toBe("~/a");
    expect(shortPath("/Users/anna/a", "/Users/ann")).toBe("/Users/anna/a");
});
