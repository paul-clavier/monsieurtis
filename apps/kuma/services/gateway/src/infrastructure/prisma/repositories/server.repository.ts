import type { ServerRepository } from "@/domain/server/server.repository";
import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma.service";

@Injectable()
export class PrismaServerRepository implements ServerRepository {
    constructor(private readonly prisma: PrismaService) {}

    async isLinked(name: string): Promise<boolean> {
        const row = await this.prisma.server.findUnique({ where: { name } });
        return !!row?.userId;
    }

    async link(name: string, userId: string): Promise<void> {
        await this.prisma.server.upsert({
            where: { name },
            create: { name, userId },
            update: { userId },
        });
    }

    async unlink(name: string, userId: string): Promise<void> {
        await this.prisma.server.updateMany({
            where: { name, userId },
            data: { userId: null },
        });
    }
}
