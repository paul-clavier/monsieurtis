import { DeliveryServiceModule } from "@/domain/delivery/delivery.service.module";
import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { TaskQueueModule } from "@/infrastructure/task-queue/task-queue.module";
import { Module } from "@nestjs/common";
import { DeliverWebhookUseCase } from "../use-cases/mutate/deliver-webhook.use-case";
import { RetryWebhookUseCase } from "../use-cases/mutate/retry-webhook.use-case";

const USE_CASES = [DeliverWebhookUseCase, RetryWebhookUseCase];

@Module({
    providers: [...USE_CASES],
    imports: [DeliveryServiceModule, RepositoriesModule, TaskQueueModule],
    exports: [...USE_CASES],
})
export class WebhookDomainModule {}
