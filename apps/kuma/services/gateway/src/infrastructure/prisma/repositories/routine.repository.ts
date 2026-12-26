import type { KumaServer } from "@/domain/delivery/kuma-server.entity";
import type { Routine } from "@/domain/routine/routine.entity";
import type { RoutineRepository } from "@/domain/routine/routine.repository";
import { Injectable } from "@nestjs/common";
import type { Routine as RoutineRow } from "../generated/client";
import { PrismaService } from "../prisma.service";

/** Nothing runs for someone who signed out. */
const LINKED = { server: { userId: { not: null } } };

const mapToRoutine = (row: RoutineRow): Routine => ({
    id: row.id,
    server: { name: row.serverName, secret: row.secret },
    cron: row.cron,
    timeZone: row.timeZone,
    nextRunAt: row.nextRunAt,
});

const keyOf = ({ id, server }: Routine) => ({ id, serverName: server.name });

@Injectable()
export class PrismaRoutineRepository implements RoutineRepository {
    constructor(private readonly prisma: PrismaService) {}

    async findByServer(name: string): Promise<Routine[]> {
        const rows = await this.prisma.routine.findMany({
            where: { serverName: name },
        });
        return rows.map(mapToRoutine);
    }

    async findDue(now: Date, limit: number): Promise<Routine[]> {
        const rows = await this.prisma.routine.findMany({
            where: { nextRunAt: { lte: now }, ...LINKED },
            orderBy: { nextRunAt: "asc" },
            take: limit,
        });
        return rows.map(mapToRoutine);
    }

    async findNextRunAt(): Promise<Date | null> {
        const { _min } = await this.prisma.routine.aggregate({
            where: LINKED,
            _min: { nextRunAt: true },
        });
        return _min.nextRunAt;
    }

    async replace(server: KumaServer, routines: Routine[]): Promise<void> {
        await this.prisma.$transaction([
            this.prisma.routine.deleteMany({
                where: { serverName: server.name },
            }),
            this.prisma.routine.createMany({
                data: routines.map(({ id, cron, timeZone, nextRunAt }) => ({
                    id,
                    serverName: server.name,
                    secret: server.secret,
                    cron,
                    timeZone,
                    nextRunAt,
                })),
            }),
        ]);
    }

    async claim(routine: Routine, nextRunAt: Date): Promise<boolean> {
        const { count } = await this.prisma.routine.updateMany({
            where: { ...keyOf(routine), nextRunAt: routine.nextRunAt },
            data: { nextRunAt },
        });
        return count === 1;
    }

    async reached(routine: Routine): Promise<void> {
        await this.prisma.routine.updateMany({
            where: { ...keyOf(routine), misses: { gt: 0 } },
            data: { misses: 0 },
        });
    }

    async retryAt(routine: Routine, from: Date, at: Date): Promise<void> {
        await this.prisma.routine.updateMany({
            where: { ...keyOf(routine), nextRunAt: from },
            data: { nextRunAt: at },
        });
    }

    async missed(routine: Routine, limit: number): Promise<void> {
        await this.prisma.$transaction([
            this.prisma.routine.updateMany({
                where: keyOf(routine),
                data: { misses: { increment: 1 } },
            }),
            this.prisma.routine.deleteMany({
                where: { ...keyOf(routine), misses: { gte: limit } },
            }),
        ]);
    }
}
