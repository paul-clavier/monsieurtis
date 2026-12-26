import type { KumaServerClient } from "@/domain/delivery/kuma-server.client";
import { KUMA_SERVER_CLIENT } from "@/domain/injection-tokens";
import type { Provider } from "@nestjs/common";
import { ModalKumaServerClient } from "./modal.client";

export const KumaServerClientProvider: Provider<KumaServerClient> = {
    provide: KUMA_SERVER_CLIENT,
    useClass: ModalKumaServerClient,
};
