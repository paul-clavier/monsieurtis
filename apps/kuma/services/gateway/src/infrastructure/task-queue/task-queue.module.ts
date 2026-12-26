import { Module } from "@nestjs/common";
import { TaskQueueClientProvider } from "./task-queue.provider";

@Module({
    providers: [TaskQueueClientProvider],
    exports: [TaskQueueClientProvider],
})
export class TaskQueueModule {}
