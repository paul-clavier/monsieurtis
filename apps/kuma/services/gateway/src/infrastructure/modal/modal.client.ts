import type {
    KumaServerCall,
    KumaServerClient,
} from "@/domain/delivery/kuma-server.client";
import type { KumaServer } from "@/domain/delivery/kuma-server.entity";
import { Injectable } from "@nestjs/common";

/** Modal keeps a call waiting while it starts the server. */
const TIMEOUT_MS = 60_000;
const NOT_NOW = [408, 425, 429, 500, 502, 503, 504];

/** Kuma's servers, each on its user's Modal account. */
@Injectable()
export class ModalKumaServerClient implements KumaServerClient {
    callWebhook(server: KumaServer, call: KumaServerCall, timeoutMs?: number) {
        return this.post(server, `/webhooks/${server.secret}`, call, timeoutMs);
    }

    startRoutine(server: KumaServer, routineId: string, call: KumaServerCall) {
        return this.post(server, `/clock/${server.secret}/${routineId}`, call);
    }

    knowsClock(server: KumaServer) {
        return this.send(server, `/clock/${server.secret}`, { method: "GET" });
    }

    private post(
        server: KumaServer,
        path: string,
        call: KumaServerCall,
        timeoutMs?: number,
    ) {
        return this.send(
            server,
            path,
            {
                method: "POST",
                headers: {
                    "Content-Type": call.contentType ?? "text/plain",
                    "X-Kuma-Delivery": call.id,
                },
                body: new Uint8Array(call.body ?? []),
            },
            timeoutMs,
        );
    }

    private async send(
        server: KumaServer,
        path: string,
        init: RequestInit,
        timeoutMs = TIMEOUT_MS,
    ) {
        try {
            const response = await fetch(
                `https://${server.name}.modal.run${path}`,
                {
                    ...init,
                    // Only the server that was named.
                    redirect: "manual",
                    signal: AbortSignal.timeout(timeoutMs),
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
