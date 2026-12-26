import { WebhookDomainModule } from "@/domain/webhook/webhook.module";
import { Module } from "@nestjs/common";
import { WebhookController } from "./webhook.controller";

@Module({
    imports: [WebhookDomainModule],
    controllers: [WebhookController],
})
export class WebhookExternalModule {}
