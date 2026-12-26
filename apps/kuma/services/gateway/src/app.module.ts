import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { AppController } from "./app.controller";
import { RoutineExternalModule } from "./presentation/api/external/routine/routine.module";
import { ServerExternalModule } from "./presentation/api/external/server/server.module";
import { SessionCopyExternalModule } from "./presentation/api/external/session-copy/session-copy.module";
import { WebhookExternalModule } from "./presentation/api/external/webhook/webhook.module";
import { TaskInternalModule } from "./presentation/api/internal/task/task.module";
import { DomainExceptionFilter } from "./presentation/errors/domain-exception.filter";

@Module({
    imports: [
        WebhookExternalModule,
        RoutineExternalModule,
        SessionCopyExternalModule,
        ServerExternalModule,
        TaskInternalModule,
    ],
    controllers: [AppController],
    providers: [{ provide: APP_FILTER, useClass: DomainExceptionFilter }],
})
export class AppModule {}
