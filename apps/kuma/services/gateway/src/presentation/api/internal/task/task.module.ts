import { RoutineDomainModule } from "@/domain/routine/routine.module";
import { WebhookDomainModule } from "@/domain/webhook/webhook.module";
import { TaskQueueModule } from "@/infrastructure/task-queue/task-queue.module";
import { Module } from "@nestjs/common";
import { TaskController } from "./task.controller";

@Module({
    imports: [RoutineDomainModule, WebhookDomainModule, TaskQueueModule],
    controllers: [TaskController],
})
export class TaskInternalModule {}
