import { ModalModule } from "@/infrastructure/modal/modal.module";
import { RepositoriesModule } from "@/infrastructure/prisma/prisma.module";
import { TaskQueueModule } from "@/infrastructure/task-queue/task-queue.module";
import { Module } from "@nestjs/common";
import { LinkServerUseCase } from "../use-cases/mutate/link-server.use-case";
import { UnlinkServerUseCase } from "../use-cases/mutate/unlink-server.use-case";

const USE_CASES = [LinkServerUseCase, UnlinkServerUseCase];

@Module({
    providers: [...USE_CASES],
    imports: [ModalModule, RepositoriesModule, TaskQueueModule],
    exports: [...USE_CASES],
})
export class ServerDomainModule {}
