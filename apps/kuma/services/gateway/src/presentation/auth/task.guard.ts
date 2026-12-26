import { TASK_QUEUE_CLIENT } from "@/domain/injection-tokens";
import type { TaskQueueClient } from "@/domain/task/task-queue.client";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";

/** Only the task queue gets in. */
@Injectable()
export class TaskGuard implements CanActivate {
    constructor(
        @Inject(TASK_QUEUE_CLIENT)
        private readonly tasks: TaskQueueClient,
    ) {}

    async canActivate(context: ExecutionContext) {
        const { headers } = context.switchToHttp().getRequest<Request>();
        if (await this.tasks.isCaller(headers.authorization)) return true;
        throw new UnauthorizedException();
    }
}
