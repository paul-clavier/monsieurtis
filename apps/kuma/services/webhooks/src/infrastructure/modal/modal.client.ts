import type { KumaServerClient } from "@/domain/webhook/kuma-server.client";
import type {
    WebhookCall,
    WebhookTarget,
} from "@/domain/webhook/webhook.entity";
import { Injectable } from "@nestjs/common";

/** Modal keeps a call waiting while it starts the server. */
const TIMEOUT_MS = 60_000;
const NOT_NOW = [408, 425, 429, 500, 502, 503, 504];

/** Kuma's servers, each on its user's Modal account. */
@Injectable()
export class ModalKumaServerClient implements KumaServerClient {
    async call(target: WebhookTarget, call: WebhookCall) {
        try {
            const response = await fetch(
                `https://${target.server}.modal.run/webhooks/${target.secret}`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": call.contentType ?? "text/plain",
                        "X-Kuma-Delivery": call.id,
                    },
                    body: new Uint8Array(call.body),
                    // Only the server that was named.
                    redirect: "manual",
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                },
            );
            await response.body?.cancel();
            const again =
                NOT_NOW.includes(response.status) ||
                (response.status >= 300 && response.status < 400);
            return again ? null : response.status;
        } catch {
            return null;
        }
    }
}
