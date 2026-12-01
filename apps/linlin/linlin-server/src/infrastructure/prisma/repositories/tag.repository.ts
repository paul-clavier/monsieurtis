import type { TagRepository } from "@/domain/tag/tag.repository";
import { PrismaService } from "@/infrastructure/prisma/prisma.service";
import {
    Tag,
    TagCreate,
    TagUpdate,
    TagWithUsage,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Injectable } from "@nestjs/common";

/** Setups readable by `visibleTo` (public ones plus their own). */
const readableBy = (visibleTo: string | null) =>
    visibleTo === null
        ? { isPublic: true }
        : { OR: [{ isPublic: true }, { ownerId: visibleTo }] };

@Injectable()
export class PrismaTagRepository implements TagRepository {
    constructor(private readonly prisma: PrismaService) {}

    getUsed({ visibleTo }: { visibleTo: string | null }): Promise<Tag[]> {
        return this.prisma.tag.findMany({
            where: { setups: { some: readableBy(visibleTo) } },
            orderBy: { name: "asc" },
        });
    }

    getAll(): Promise<Tag[]> {
        return this.prisma.tag.findMany({ orderBy: { name: "asc" } });
    }

    async getAllWithUsage({
        visibleTo,
    }: {
        visibleTo: string | null;
    }): Promise<TagWithUsage[]> {
        const rows = await this.prisma.tag.findMany({
            orderBy: { name: "asc" },
            include: {
                _count: {
                    select: {
                        setups: { where: readableBy(visibleTo) },
                        ingredients: true,
                    },
                },
            },
        });
        return rows.map(({ _count, ...tag }) => ({
            ...tag,
            setupCount: _count.setups,
            ingredientCount: _count.ingredients,
        }));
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

    update(name: string, { name: newName, categoryName }: TagUpdate) {
        return this.prisma.$transaction(async (tx) => {
            // The setup/ingredient join tables reference the name with
            // ON UPDATE CASCADE: a rename follows there on its own.
            const tag = await tx.tag.update({
                where: { name },
                data: {
                    ...(newName !== undefined && { name: newName }),
                    ...(categoryName !== undefined && {
                        category:
                            categoryName === null
                                ? { disconnect: true }
                                : {
                                      connectOrCreate: {
                                          where: { name: categoryName },
                                          create: { name: categoryName },
                                      },
                                  },
                    }),
                },
            });
            if (newName !== undefined && newName !== name) {
                // Saved views keep tag names in a plain array.
                await tx.$executeRaw`
                    UPDATE "SetupView"
                    SET "tagNames" = array_replace("tagNames", ${name}, ${newName})
                    WHERE ${name} = ANY("tagNames")
                `;
            }
            return tag;
        });
    }

    async delete(name: string): Promise<void> {
        await this.prisma.$transaction(async (tx) => {
            await tx.$executeRaw`
                UPDATE "SetupView"
                SET "tagNames" = array_remove("tagNames", ${name})
                WHERE ${name} = ANY("tagNames")
            `;
            // Join rows go with the tag (ON DELETE CASCADE).
            await tx.tag.delete({ where: { name } });
        });
    }
}
