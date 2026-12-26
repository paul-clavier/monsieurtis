import { DATABASE_URL } from "@/app.constants";
import {
    ROUTINE_REPOSITORY,
    SERVER_REPOSITORY,
} from "@/domain/injection-tokens";
import type { RoutineRepository } from "@/domain/routine/routine.repository";
import type { ServerRepository } from "@/domain/server/server.repository";
import type { Provider } from "@nestjs/common";
import { Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { PrismaRoutineRepository } from "./repositories/routine.repository";
import { PrismaServerRepository } from "./repositories/server.repository";

const PrismaServiceProvider: Provider<PrismaService> = {
    provide: PrismaService,
    useFactory: () => new PrismaService(DATABASE_URL),
};

const RoutineRepositoryProvider: Provider<RoutineRepository> = {
    provide: ROUTINE_REPOSITORY,
    useClass: PrismaRoutineRepository,
};

const ServerRepositoryProvider: Provider<ServerRepository> = {
    provide: SERVER_REPOSITORY,
    useClass: PrismaServerRepository,
};

const REPOSITORIES = [RoutineRepositoryProvider, ServerRepositoryProvider];

@Module({
    providers: [PrismaServiceProvider, ...REPOSITORIES],
    exports: [...REPOSITORIES],
})
export class RepositoriesModule {}
