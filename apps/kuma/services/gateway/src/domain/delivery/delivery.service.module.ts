import { ModalModule } from "@/infrastructure/modal/modal.module";
import { Module } from "@nestjs/common";
import { DeliveryService } from "./delivery.service";

@Module({
    providers: [DeliveryService],
    imports: [ModalModule],
    exports: [DeliveryService, ModalModule],
})
export class DeliveryServiceModule {}
