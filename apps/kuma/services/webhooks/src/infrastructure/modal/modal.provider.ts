import { KUMA_SERVER_CLIENT } from "@/domain/injection-tokens";
import type { KumaServerClient } from "@/domain/webhook/kuma-server.client";
import type { Provider } from "@nestjs/common";
import { ModalKumaServerClient } from "./modal.client";

export const KumaServerClientProvider: Provider<KumaServerClient> = {
    provide: KUMA_SERVER_CLIENT,
    useClass: ModalKumaServerClient,
};
