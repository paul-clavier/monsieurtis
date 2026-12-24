import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Schedule } from "./clock";
import { Clock } from "./clock";

const nine: Schedule = { id: "a", cron: "0 9 * * *", timeZone: "Europe/Paris" };
const calls = vi.fn();
let routines: Schedule[];

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    calls.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", calls);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    routines = [nine];
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const sent = () =>
    calls.mock.calls.map(
        ([, init]) => JSON.parse((init as { body: string }).body) as unknown,
    );

it("tells the clock the routines, and again only when they change", async () => {
    const clock = new Clock("https://clock", () => routines, vi.fn());
    clock.update();
    await vi.waitFor(() => expect(calls).toHaveBeenCalledTimes(1));
    await new Promise((done) => setTimeout(done, 20));
    clock.update();
    await new Promise((done) => setTimeout(done, 20));
    expect(sent()).toEqual([{ routines: [nine] }]);

    routines = [];
    clock.update();
    await vi.waitFor(() => expect(calls).toHaveBeenCalledTimes(2));
    expect(sent()[1]).toEqual({ routines: [] });
});

it("sends a change made while it was telling", async () => {
    let answer!: (response: Response) => void;
    calls.mockReturnValueOnce(new Promise((done) => (answer = done)));
    const clock = new Clock("https://clock", () => routines, vi.fn());
    clock.update();
    routines = [];
    clock.update();
    answer(new Response(null, { status: 204 }));
    await vi.waitFor(() => expect(calls).toHaveBeenCalledTimes(2));
    expect(sent()[1]).toEqual({ routines: [] });
});

it("says when it can't, and goes on until it can", async () => {
    calls.mockResolvedValueOnce(new Response(null, { status: 403 }));
    const changed = vi.fn();
    const clock = new Clock("https://clock", () => routines, changed);
    clock.update();
    await vi.waitFor(() => expect(clock.error).toBe("It answered 403"));
    await vi.waitFor(() => expect(clock.error).toBeNull(), { timeout: 4000 });
    expect(changed).toHaveBeenCalledTimes(2);
});
