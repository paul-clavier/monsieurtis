import { RetryWebhookUseCase } from "@/domain/use-cases/mutate/retry-webhook.use-case";
import { RunDueRoutinesUseCase } from "@/domain/use-cases/mutate/run-due-routines.use-case";
import { TaskGuard } from "@/presentation/auth/task.guard";
import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Post,
    UseGuards,
} from "@nestjs/common";
import { WebhookTaskDto } from "../../common/task/task.dto";

/** What the queue calls back. An error makes it try again. */
@Controller("tasks")
@UseGuards(TaskGuard)
export class TaskController {
    constructor(
        private readonly retryWebhook: RetryWebhookUseCase,
        private readonly runDueRoutines: RunDueRoutinesUseCase,
    ) {}

    @Post("/webhooks")
    @HttpCode(HttpStatus.NO_CONTENT)
    async webhook(@Body() { token, id, contentType, body }: WebhookTaskDto) {
        await this.retryWebhook.execute({
            token,
            call: { id, contentType, body: Buffer.from(body, "base64") },
        });
    }

    /** The clock of every user's routines. */
    @Post("/routines")
    @HttpCode(HttpStatus.NO_CONTENT)
    async routines() {
        await this.runDueRoutines.execute({ now: new Date() });
    }
}
