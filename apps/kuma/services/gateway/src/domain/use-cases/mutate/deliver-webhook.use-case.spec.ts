import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
import type { TaskQueueClient } from "@/domain/task/task-queue.client";
import {
    WebhookNotFoundError,
    WebhookRefusedError,
} from "@/domain/webhook/webhook.error";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeliverWebhookUseCase } from "./deliver-webhook.use-case";

const port = {
    token: Buffer.from(
        "ann--kuma-kuma-web.abcdefghijklmnopqrstuvwxyz012345",
    ).toString("base64url"),
    contentType: "application/json",
    body: Buffer.from("{}"),
};

describe("DeliverWebhookUseCase", () => {
    const call = vi.fn<KumaServerClient["callWebhook"]>();
    const queue = vi.fn<TaskQueueClient["deliverWebhook"]>();
    const isLinked = vi.fn();
    let useCase: DeliverWebhookUseCase;
    beforeEach(() => {
        call.mockReset();
        queue.mockReset();
        isLinked.mockResolvedValue(true);
        useCase = new DeliverWebhookUseCase(
            { callWebhook: call, startRoutine: vi.fn(), knowsClock: vi.fn() },
            { isLinked, link: vi.fn(), unlink: vi.fn() },
            {
                deliverWebhook: queue,
                runRoutinesAt: vi.fn(),
                isCaller: vi.fn(),
            },
        );
    });

    it("calls nothing for someone who isn't signed in", async () => {
        isLinked.mockResolvedValue(false);
        await expect(useCase.execute(port)).rejects.toThrow(
            WebhookNotFoundError,
        );
        expect(call).not.toHaveBeenCalled();
        expect(queue).not.toHaveBeenCalled();
    });

    it("gives the server's answer", async () => {
        call.mockResolvedValue(202);
        await expect(useCase.execute(port)).resolves.toEqual({ status: 202 });
        expect(call).toHaveBeenCalledOnce();
        expect(queue).not.toHaveBeenCalled();
    });

    it("leaves it to the queue, under the same id, when the server sleeps", async () => {
        call.mockResolvedValue(null);
        await expect(useCase.execute(port)).resolves.toEqual({ status: null });
        expect(call).toHaveBeenCalledOnce();
        expect(queue).toHaveBeenCalledWith({
            token: port.token,
            call: call.mock.calls[0]![1],
        });
    });

    it("doesn't say a call is pending when the queue didn't take it", async () => {
        call.mockResolvedValue(null);
        queue.mockRejectedValue(new Error("no queue"));
        await expect(useCase.execute(port)).rejects.toThrow("no queue");
    });

    it("says when the webhook is gone, or the call refused", async () => {
        call.mockResolvedValue(404);
        await expect(useCase.execute(port)).rejects.toThrow(
            WebhookNotFoundError,
        );
        call.mockResolvedValue(413);
        await expect(useCase.execute(port)).rejects.toThrow(
            WebhookRefusedError,
        );
    });

    it("calls nothing for a token that isn't one", async () => {
        await expect(
            useCase.execute({ ...port, token: "nothing" }),
        ).rejects.toThrow(WebhookNotFoundError);
        expect(call).not.toHaveBeenCalled();
    });
});
