import { ModalModule } from "@/infrastructure/modal/modal.module";
import { Module } from "@nestjs/common";
import { DeliverWebhookUseCase } from "../use-cases/mutate/deliver-webhook.use-case";

const USE_CASES = [DeliverWebhookUseCase];

@Module({
    providers: [...USE_CASES],
    imports: [ModalModule],
    exports: [...USE_CASES],
})
export class WebhookDomainModule {}
