import type { TagRepository } from "@/domain/tag/tag.repository";
import { PrismaService } from "@/infrastructure/prisma/prisma.service";
import {
    Tag,
    TagCreate,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Injectable } from "@nestjs/common";

@Injectable()
export class PrismaTagRepository implements TagRepository {
    constructor(private readonly prisma: PrismaService) {}

    getUsed({ visibleTo }: { visibleTo: string | null }): Promise<Tag[]> {
        const readable =
            visibleTo === null
                ? { isPublic: true }
                : { OR: [{ isPublic: true }, { ownerId: visibleTo }] };
        return this.prisma.tag.findMany({
            where: { setups: { some: readable } },
            orderBy: { name: "asc" },
        });
    }

    getAll(): Promise<Tag[]> {
        return this.prisma.tag.findMany({ orderBy: { name: "asc" } });
    }

    findByName(name: string): Promise<Tag | null> {
        return this.prisma.tag.findUnique({ where: { name } });
    }

    create({ name, categoryName }: TagCreate): Promise<Tag> {
        return this.prisma.tag.create({
            data: {
                name,
                ...(categoryName !== null && {
                    category: {
                        connectOrCreate: {
                            where: { name: categoryName },
                            create: { name: categoryName },
                        },
                    },
                }),
            },
        });
    }
}
