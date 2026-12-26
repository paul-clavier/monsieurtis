import type { Routine } from "@/domain/routine/routine.entity";
import {
    InvalidScheduleError,
    ServerNotConfirmedError,
    ServerNotLinkedError,
} from "@/domain/routine/routine.error";
import { describe, expect, it, vi } from "vitest";
import { ReplaceRoutinesUseCase } from "./replace-routines.use-case";

const server = { name: "ann--kuma-kuma-web", secret: "s".repeat(32) };
const token = Buffer.from(`${server.name}.${server.secret}`).toString(
    "base64url",
);
const schedule = { id: "a", cron: "0 9 * * *", timeZone: "Europe/Paris" };

const setUp = (
    known: number | null,
    earlier: Routine[] = [],
    linked = true,
) => {
    const replace = vi.fn().mockResolvedValue(undefined);
    const knowsClock = vi.fn().mockResolvedValue(known);
    const runRoutinesAt = vi.fn().mockResolvedValue(undefined);
    const first = new Date("2030-01-01T08:00:00Z");
    const useCase = new ReplaceRoutinesUseCase(
        { knowsClock, callWebhook: vi.fn(), startRoutine: vi.fn() },
        {
            isLinked: vi.fn().mockResolvedValue(linked),
            link: vi.fn(),
            unlink: vi.fn(),
        },
        {
            replace,
            findByServer: vi.fn().mockResolvedValue(earlier),
            findDue: vi.fn(),
            findNextRunAt: vi.fn().mockResolvedValue(first),
            claim: vi.fn(),
            reached: vi.fn(),
            retryAt: vi.fn(),
            missed: vi.fn(),
        },
        { runRoutinesAt, deliverWebhook: vi.fn(), isCaller: vi.fn() },
    );
    return { replace, knowsClock, runRoutinesAt, first, useCase };
};

describe("ReplaceRoutinesUseCase", () => {
    it.each([404, 200, null])(
        "changes nothing unless the server confirms (%s)",
        async (known) => {
            const { replace, useCase } = setUp(known);
            await expect(
                useCase.execute({ token, routines: [schedule] }),
            ).rejects.toThrow(ServerNotConfirmedError);
            expect(replace).not.toHaveBeenCalled();
        },
    );

    it("calls nothing for a token that names no Kuma server", async () => {
        const { knowsClock, useCase } = setUp(204);
        const other = Buffer.from(`example.${server.secret}`);
        await expect(
            useCase.execute({
                token: other.toString("base64url"),
                routines: [],
            }),
        ).rejects.toThrow(ServerNotConfirmedError);
        expect(knowsClock).not.toHaveBeenCalled();
    });

    it("refuses the routines of someone who isn't signed in", async () => {
        const { replace, runRoutinesAt, useCase } = setUp(204, [], false);
        await expect(
            useCase.execute({ token, routines: [schedule] }),
        ).rejects.toThrow(ServerNotLinkedError);
        expect(replace).not.toHaveBeenCalled();
        expect(runRoutinesAt).not.toHaveBeenCalled();
    });

    it("keeps a due run, and plans anew what changed", async () => {
        const due = new Date("2020-01-01T08:00:00Z");
        const { replace, useCase } = setUp(204, [
            { ...schedule, server, nextRunAt: due },
            { ...schedule, id: "b", server, nextRunAt: due },
        ]);
        await useCase.execute({
            token,
            routines: [schedule, { ...schedule, id: "b", cron: "0 10 * * *" }],
        });
        const [to, routines] = replace.mock.calls[0] as [unknown, Routine[]];
        expect(to).toEqual(server);
        expect(routines[0]!.nextRunAt).toEqual(due);
        expect(routines[1]!.nextRunAt.getTime()).toBeGreaterThan(Date.now());
    });

    it("asks to be woken up for the first routine of all", async () => {
        const { runRoutinesAt, first, useCase } = setUp(204);
        await useCase.execute({ token, routines: [schedule] });
        expect(runRoutinesAt).toHaveBeenCalledExactlyOnceWith(first);
    });

    it.each(["* * * * * *", "every day", "0 0 30 2 *"])(
        "refuses the schedule %s",
        async (cron) => {
            const { replace, useCase } = setUp(204);
            await expect(
                useCase.execute({ token, routines: [{ ...schedule, cron }] }),
            ).rejects.toThrow(InvalidScheduleError);
            expect(replace).not.toHaveBeenCalled();
        },
    );
});
