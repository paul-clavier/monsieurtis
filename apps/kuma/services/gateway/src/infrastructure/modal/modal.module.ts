import { Module } from "@nestjs/common";
import { KumaServerClientProvider } from "./modal.provider";

@Module({
    providers: [KumaServerClientProvider],
    exports: [KumaServerClientProvider],
})
export class ModalModule {}
