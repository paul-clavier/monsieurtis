import { DeliveryServiceModule } from "@/domain/delivery/delivery.service.module";
import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { TaskQueueModule } from "@/infrastructure/task-queue/task-queue.module";
import { Module } from "@nestjs/common";
import { ReplaceRoutinesUseCase } from "../use-cases/mutate/replace-routines.use-case";
import { RunDueRoutinesUseCase } from "../use-cases/mutate/run-due-routines.use-case";

const USE_CASES = [ReplaceRoutinesUseCase, RunDueRoutinesUseCase];

@Module({
    providers: [...USE_CASES],
    imports: [DeliveryServiceModule, RepositoriesModule, TaskQueueModule],
    exports: [...USE_CASES],
})
export class RoutineDomainModule {}
