import { TASK_QUEUE_URL } from "@/app.constants";
import { TASK_QUEUE_CLIENT } from "@/domain/injection-tokens";
import type { TaskQueueClient } from "@/domain/task/task-queue.client";
import { createTaskQueue } from "@monsieurtis/task-queue";
import type { Provider } from "@nestjs/common";
import { HttpTaskQueueClient } from "./task-queue.client";

export const TaskQueueClientProvider: Provider<TaskQueueClient> = {
    provide: TASK_QUEUE_CLIENT,
    useFactory: () => new HttpTaskQueueClient(createTaskQueue(TASK_QUEUE_URL)),
};
