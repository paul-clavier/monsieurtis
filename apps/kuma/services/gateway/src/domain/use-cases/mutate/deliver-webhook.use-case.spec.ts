import { DeliveryService } from "@/domain/delivery/delivery.service";
import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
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
    let useCase: DeliverWebhookUseCase;
    beforeEach(() => {
        call.mockReset();
        useCase = new DeliverWebhookUseCase(
            { callWebhook: call, startRoutine: vi.fn(), knowsClock: vi.fn() },
            new DeliveryService(),
        );
    });

    it("gives the server's answer", async () => {
        call.mockResolvedValue(202);
        await expect(useCase.execute(port)).resolves.toEqual({ status: 202 });
        expect(call).toHaveBeenCalledOnce();
    });

    it("tries again under the same id while the server wakes up", async () => {
        call.mockResolvedValueOnce(null).mockResolvedValueOnce(202);
        const done = useCase.execute(port);
        await expect(done).resolves.toEqual({ status: 202 });
        const [first, second] = call.mock.calls.map(([, sent]) => sent.id);
        expect(second).toBe(first);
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
