import { ServerNotConfirmedError } from "@/domain/routine/routine.error";
import { describe, expect, it, vi } from "vitest";
import { LinkServerUseCase } from "./link-server.use-case";

const name = "ann--kuma-kuma-web";
const token = Buffer.from(`${name}.${"s".repeat(32)}`).toString("base64url");

const setUp = (known: number | null, next: Date | null = null) => {
    const link = vi.fn().mockResolvedValue(undefined);
    const runRoutinesAt = vi.fn().mockResolvedValue(undefined);
    const useCase = new LinkServerUseCase(
        {
            knowsClock: vi.fn().mockResolvedValue(known),
            callWebhook: vi.fn(),
            startRoutine: vi.fn(),
        },
        { link, unlink: vi.fn(), isLinked: vi.fn() },
        {
            replace: vi.fn(),
            findByServer: vi.fn(),
            findDue: vi.fn(),
            findNextRunAt: vi.fn().mockResolvedValue(next),
            claim: vi.fn(),
            reached: vi.fn(),
            retryAt: vi.fn(),
            missed: vi.fn(),
        },
        { runRoutinesAt, deliverWebhook: vi.fn(), isCaller: vi.fn() },
    );
    return { link, runRoutinesAt, useCase };
};

describe("LinkServerUseCase", () => {
    it.each([404, null])(
        "links nothing that the server doesn't confirm (%s)",
        async (known) => {
            const { link, useCase } = setUp(known);
            await expect(
                useCase.execute({ token, userId: "ann" }),
            ).rejects.toThrow(ServerNotConfirmedError);
            expect(link).not.toHaveBeenCalled();
        },
    );

    it("links it, and wakes up for the routines it had", async () => {
        const next = new Date("2030-01-01T08:00:00Z");
        const { link, runRoutinesAt, useCase } = setUp(204, next);
        await useCase.execute({ token, userId: "ann" });
        expect(link).toHaveBeenCalledExactlyOnceWith(name, "ann");
        expect(runRoutinesAt).toHaveBeenCalledExactlyOnceWith(next);
    });
});
