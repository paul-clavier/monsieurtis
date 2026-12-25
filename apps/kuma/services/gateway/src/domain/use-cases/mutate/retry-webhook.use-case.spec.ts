import { WebhookUnreachableError } from "@/domain/webhook/webhook.error";
import { describe, expect, it, vi } from "vitest";
import { RetryWebhookUseCase } from "./retry-webhook.use-case";

const task = {
    token: Buffer.from(
        "ann--kuma-kuma-web.abcdefghijklmnopqrstuvwxyz012345",
    ).toString("base64url"),
    call: { id: "1", body: Buffer.from("{}") },
};
const setUp = (answer: number | null) =>
    new RetryWebhookUseCase({
        callWebhook: vi.fn().mockResolvedValue(answer),
        startRoutine: vi.fn(),
        knowsClock: vi.fn(),
    });

describe("RetryWebhookUseCase", () => {
    it("asks the queue for another try while the server sleeps", () =>
        expect(setUp(null).execute(task)).rejects.toThrow(
            WebhookUnreachableError,
        ));

    it.each([202, 404, 413])("stops at the answer %s", (answer) =>
        expect(setUp(answer).execute(task)).resolves.toBeUndefined(),
    );
});
