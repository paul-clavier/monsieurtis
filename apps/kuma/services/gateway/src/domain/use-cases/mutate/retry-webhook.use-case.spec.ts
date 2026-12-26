import { WebhookUnreachableError } from "@/domain/webhook/webhook.error";
import { describe, expect, it, vi } from "vitest";
import { RetryWebhookUseCase } from "./retry-webhook.use-case";

const task = {
    token: Buffer.from(
        "ann--kuma-kuma-web.abcdefghijklmnopqrstuvwxyz012345",
    ).toString("base64url"),
    call: { id: "1", body: Buffer.from("{}") },
};
const setUp = (answer: number | null, linked = true) => {
    const callWebhook = vi.fn().mockResolvedValue(answer);
    const useCase = new RetryWebhookUseCase(
        { callWebhook, startRoutine: vi.fn(), knowsClock: vi.fn() },
        {
            isLinked: vi.fn().mockResolvedValue(linked),
            link: vi.fn(),
            unlink: vi.fn(),
        },
    );
    return { callWebhook, useCase };
};

describe("RetryWebhookUseCase", () => {
    it("asks the queue for another try while the server sleeps", () =>
        expect(setUp(null).useCase.execute(task)).rejects.toThrow(
            WebhookUnreachableError,
        ));

    it.each([202, 404, 413])("stops at the answer %s", (answer) =>
        expect(setUp(answer).useCase.execute(task)).resolves.toBeUndefined(),
    );

    it("forgets the call of someone who signed out", async () => {
        const { callWebhook, useCase } = setUp(202, false);
        await useCase.execute(task);
        expect(callWebhook).not.toHaveBeenCalled();
    });
});
