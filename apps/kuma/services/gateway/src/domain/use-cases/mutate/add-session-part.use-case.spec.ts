import type { UserCopies } from "@/domain/session-copy/session-copy.entity";
import {
    MAX_PART_SIZE,
    MAX_TOTAL_SIZE,
} from "@/domain/session-copy/session-copy.entity";
import type { SessionCopyStorage } from "@/domain/session-copy/session-copy.storage";
import { expect, it, vi } from "vitest";
import { AddSessionPartUseCase } from "./add-session-part.use-case";

const userId = "7f1c1a52-6a2e-4b7f-9d55-0a8c1f2b3c4d";
const id = "0b9d3a7e-1111-4222-8333-444455556666";
const content = new Uint8Array(10);
const known = { id, parts: [0], offset: 30, detailsTag: null, deleted: false };

const setUp = (copies: Partial<UserCopies> = {}, isFirst = true) => {
    const addPart = vi.fn(() => Promise.resolve(isFirst));
    const useCase = new AddSessionPartUseCase({
        findByUser: () =>
            Promise.resolve({
                hasKeyProof: true,
                sessions: [],
                size: 0,
                ...copies,
            }),
        addPart,
    } as unknown as SessionCopyStorage);
    return { useCase, addPart };
};

it("adds what is new to the end of the session", async () => {
    const { useCase, addPart } = setUp({ sessions: [known] });
    const port = { userId, id, offset: 30, content };
    expect(await useCase.execute(port)).toBe(40);
    expect(addPart).toHaveBeenCalledWith(userId, id, 30, content);
    expect(await setUp().useCase.execute({ ...port, offset: 0 })).toBe(10);
});

it("refuses a part that leaves a gap, or covers another", async () => {
    const { useCase, addPart } = setUp({ sessions: [known] });
    for (const offset of [0, 29, 31])
        await expect(
            useCase.execute({ userId, id, offset, content }),
        ).rejects.toThrow("Another computer");
    expect(addPart).not.toHaveBeenCalled();
    // Another computer was there a moment before.
    await expect(
        setUp({ sessions: [known] }, false).useCase.execute({
            userId,
            id,
            offset: 30,
            content,
        }),
    ).rejects.toThrow("Another computer");
});

it("refuses a deleted session, a bad name, and what is too large", async () => {
    const port = { userId, id, offset: 0, content };
    await expect(
        setUp({ sessions: [{ ...known, deleted: true }] }).useCase.execute(
            port,
        ),
    ).rejects.toThrow("deleted");
    for (const bad of ["../x", `${id}/..`, "", "key-proof"])
        await expect(
            setUp().useCase.execute({ ...port, id: bad }),
        ).rejects.toThrow("isn't online");
    for (const size of [0, MAX_PART_SIZE + 1])
        await expect(
            setUp().useCase.execute({
                ...port,
                content: new Uint8Array(size),
            }),
        ).rejects.toThrow("too large");
    await expect(
        setUp({ size: MAX_TOTAL_SIZE }).useCase.execute(port),
    ).rejects.toThrow("no room");
});
