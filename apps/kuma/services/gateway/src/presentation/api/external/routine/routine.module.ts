import { RoutineDomainModule } from "@/domain/routine/routine.module";
import { Module } from "@nestjs/common";
import { RoutineController } from "./routine.controller";

@Module({
    imports: [RoutineDomainModule],
    controllers: [RoutineController],
})
export class RoutineExternalModule {}
