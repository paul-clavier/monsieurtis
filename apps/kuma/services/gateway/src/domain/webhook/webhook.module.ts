import { DeliveryServiceModule } from "@/domain/delivery/delivery.service.module";
import { Module } from "@nestjs/common";
import { DeliverWebhookUseCase } from "../use-cases/mutate/deliver-webhook.use-case";

const USE_CASES = [DeliverWebhookUseCase];

@Module({
    providers: [...USE_CASES],
    imports: [DeliveryServiceModule],
    exports: [...USE_CASES],
})
export class WebhookDomainModule {}
