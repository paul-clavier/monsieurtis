import { DATABASE_URL } from "@/app.constants";
import { ROUTINE_REPOSITORY } from "@/domain/injection-tokens";
import type { RoutineRepository } from "@/domain/routine/routine.repository";
import type { Provider } from "@nestjs/common";
import { Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { PrismaRoutineRepository } from "./repositories/routine.repository";

const PrismaServiceProvider: Provider<PrismaService> = {
    provide: PrismaService,
    useFactory: () => new PrismaService(DATABASE_URL),
};

const RoutineRepositoryProvider: Provider<RoutineRepository> = {
    provide: ROUTINE_REPOSITORY,
    useClass: PrismaRoutineRepository,
};

@Module({
    providers: [PrismaServiceProvider, RoutineRepositoryProvider],
    exports: [RoutineRepositoryProvider],
})
export class RepositoriesModule {}
