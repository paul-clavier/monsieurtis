import { RoutineDomainModule } from "@/domain/routine/routine.module";
import { Module } from "@nestjs/common";
import { ClockTask } from "./clock.task";

@Module({
    imports: [RoutineDomainModule],
    providers: [ClockTask],
})
export class TaskModule {}
