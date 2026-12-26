import { Logger } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppApiClient } from "../app/app-api.client";
import type { OpenApiSpec } from "../app/app.entity";
import { ToolService } from "./tool.service";

const APPS = [
    { id: "one", url: "https://one.test" },
    { id: "two", url: "https://two.test" },
];
const spec = (operationId: string): OpenApiSpec => ({
    info: { title: "" },
    paths: {
        "/api/x": { get: { operationId, security: [{ sso: ["one:read"] }] } },
    },
});

describe("ToolService", () => {
    const fetchSpec = vi.fn<AppApiClient["fetchSpec"]>();
    let service: ToolService;
    const names = async () =>
        (await service.getAll()).flatMap(({ tools }) =>
            tools.map(({ name }) => name),
        );

    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
        fetchSpec.mockReset().mockResolvedValue(spec("a"));
        service = new ToolService(APPS, { fetchSpec, call: vi.fn() });
    });
    afterEach(() => vi.useRealTimers());

    it("reads each spec once for calls that come together", async () => {
        await Promise.all([names(), names(), names()]);
        expect(await names()).toEqual(["one_a", "two_a"]);
        expect(fetchSpec).toHaveBeenCalledTimes(2);
    });

    it("has the new tools a minute after a deploy", async () => {
        await names();
        fetchSpec.mockResolvedValue(spec("b"));
        expect(await names()).toEqual(["one_a", "two_a"]);
        vi.advanceTimersByTime(60_001);
        expect(await names()).toEqual(["one_b", "two_b"]);
    });

    it("keeps the others when an app is down, and its last tools", async () => {
        fetchSpec.mockImplementation((app) =>
            app.id === "one"
                ? Promise.reject(new Error("down"))
                : Promise.resolve(spec("a")),
        );
        expect(await names()).toEqual(["two_a"]);
        fetchSpec.mockResolvedValue(spec("a"));
        expect(await names()).toEqual(["one_a", "two_a"]);
        vi.advanceTimersByTime(60_001);
        fetchSpec.mockRejectedValue(new Error("down"));
        expect(await names()).toEqual(["one_a", "two_a"]);
    });
});
