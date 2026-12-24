import { DeliveryService } from "@/domain/delivery/delivery.service";
import type { Routine } from "@/domain/routine/routine.entity";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RunDueRoutinesUseCase } from "./run-due-routines.use-case";

const now = new Date("2026-12-24T08:00:02Z");
const routine: Routine = {
    id: "5f0c0c56-6f0e-4d0c-9d2a-0f4f6a1f2b11",
    server: { name: "ann--kuma-kuma-web", secret: "s".repeat(32) },
    cron: "0 9 * * *",
    timeZone: "Europe/Paris",
    // Two days late: the clock was stopped.
    nextRunAt: new Date("2026-12-22T08:00:00Z"),
};
const tomorrow = new Date("2026-12-25T08:00:00Z");

const setUp = (due: Routine[], answer: number | null) => {
    const startRoutine = vi.fn().mockResolvedValue(answer);
    const routines = {
        findByServer: vi.fn(),
        findDue: vi.fn().mockResolvedValue(due),
        replace: vi.fn(),
        claim: vi.fn().mockResolvedValue(true),
        reached: vi.fn().mockResolvedValue(undefined),
        retryAt: vi.fn().mockResolvedValue(undefined),
        missed: vi.fn().mockResolvedValue(undefined),
    };
    const useCase = new RunDueRoutinesUseCase(
        { startRoutine, callWebhook: vi.fn(), knowsClock: vi.fn() },
        routines,
        new DeliveryService(),
    );
    return { startRoutine, routines, useCase };
};

describe("RunDueRoutinesUseCase", () => {
    beforeEach(() => {
        vi.useFakeTimers({ now, toFake: ["Date"] });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("runs a missed routine once, and plans it in its own time zone", async () => {
        const { startRoutine, routines, useCase } = setUp([routine], 202);
        await useCase.execute({ now });
        await vi.waitFor(() => expect(routines.reached).toHaveBeenCalledOnce());
        expect(routines.claim).toHaveBeenCalledWith(routine, tomorrow);
        expect(startRoutine).toHaveBeenCalledOnce();
        expect(startRoutine).toHaveBeenCalledWith(routine.server, routine.id, {
            id: `${routine.id}-${routine.nextRunAt.getTime()}`,
        });
    });

    it("leaves a routine that another clock took", async () => {
        const { startRoutine, routines, useCase } = setUp([routine], 202);
        routines.claim.mockResolvedValue(false);
        await useCase.execute({ now });
        expect(startRoutine).not.toHaveBeenCalled();
    });

    it("counts the calls to a routine that is gone", async () => {
        const { routines, useCase } = setUp([routine], 404);
        await useCase.execute({ now });
        await vi.waitFor(() =>
            expect(routines.missed).toHaveBeenCalledWith(routine, 10),
        );
    });

    it("tries again later when the server can't be reached", async () => {
        const { routines, useCase } = setUp([routine], null);
        vi.spyOn(DeliveryService.prototype, "deliver").mockResolvedValueOnce(
            null,
        );
        await useCase.execute({ now });
        await vi.waitFor(() =>
            expect(routines.retryAt).toHaveBeenCalledWith(
                routine,
                tomorrow,
                new Date(now.getTime() + 5 * 60_000),
            ),
        );
    });

    it("isn't stopped by a schedule that never comes again", async () => {
        const never = { ...routine, cron: "0 0 30 2 *" };
        const { startRoutine, routines, useCase } = setUp(
            [never, routine],
            202,
        );
        await useCase.execute({ now });
        expect(routines.missed).toHaveBeenCalledWith(never, 1);
        await vi.waitFor(() => expect(startRoutine).toHaveBeenCalledOnce());
    });
});
