import type { TagRepository, TagWrite } from "@/domain/tag/tag.repository";
import { Prisma } from "@/infrastructure/prisma/generated/client";
import { PrismaService } from "@/infrastructure/prisma/prisma.service";
import {
    Tag,
    TagGroup,
    TagGroupUpdate,
    TagWithUsage,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { Injectable } from "@nestjs/common";

/** Setups readable by `visibleTo` (public ones plus their own). */
const readableBy = (visibleTo: string | null) =>
    visibleTo === null
        ? { isPublic: true }
        : { OR: [{ isPublic: true }, { ownerId: visibleTo }] };

const TAG_SELECT = { name: true, parentName: true, groupId: true } as const;

type Tx = Prisma.TransactionClient;

@Injectable()
export class PrismaTagRepository implements TagRepository {
    constructor(private readonly prisma: PrismaService) {}

    getUsed({ visibleTo }: { visibleTo: string | null }): Promise<Tag[]> {
        return this.prisma.tag.findMany({
            where: { setups: { some: readableBy(visibleTo) } },
            select: TAG_SELECT,
            orderBy: { name: "asc" },
        });
    }

    getAll(): Promise<Tag[]> {
        return this.prisma.tag.findMany({
            select: TAG_SELECT,
            orderBy: { name: "asc" },
        });
    }

    getGroups(): Promise<TagGroup[]> {
        return this.prisma.tagGroup.findMany({
            orderBy: [{ position: "asc" }, { name: "asc" }],
        });
    }

    getAllWithUsage({
        visibleTo,
    }: {
        visibleTo: string | null;
    }): Promise<TagWithUsage[]> {
        // `closure` pairs every tag with itself and each tag below it. With
        // no viewer, `ownerId = NULL` is never true: public setups only.
        return this.prisma.$queryRaw<TagWithUsage[]>`
            WITH RECURSIVE closure("ancestor", "descendant") AS (
                SELECT "name", "name" FROM "Tag"
              UNION
                SELECT closure."ancestor", tag."name" FROM "Tag" tag
                JOIN closure ON tag."parentName" = closure."descendant"
            )
            SELECT
                tag."name",
                tag."parentName",
                tag."groupId",
                (
                    SELECT COUNT(DISTINCT link."A") FROM closure
                    JOIN "_SetupToTag" link ON link."B" = closure."descendant"
                    JOIN "Setup" setup ON setup."id" = link."A"
                    WHERE closure."ancestor" = tag."name"
                      AND (setup."isPublic" OR setup."ownerId" = ${visibleTo})
                )::INTEGER AS "setupCount",
                (
                    SELECT COUNT(DISTINCT link."A") FROM closure
                    JOIN "_IngredientToTag" link ON link."B" = closure."descendant"
                    WHERE closure."ancestor" = tag."name"
                )::INTEGER AS "ingredientCount"
            FROM "Tag" tag
            ORDER BY tag."name"
        `;
    }

    findByName(name: string): Promise<Tag | null> {
        return this.prisma.tag.findUnique({
            where: { name },
            select: TAG_SELECT,
        });
    }

    findGroup(id: string): Promise<TagGroup | null> {
        return this.prisma.tagGroup.findUnique({ where: { id } });
    }

    create({
        name,
        parentName,
        groupName,
    }: Required<TagWrite> & { name: string }): Promise<Tag> {
        return this.prisma.$transaction(async (tx) => {
            const groupId = await this.groupIdFor(tx, parentName, groupName);
            return tx.tag.create({
                data: { name, parentName, groupId },
                select: TAG_SELECT,
            });
        });
    }

    update(name: string, data: TagWrite): Promise<Tag> {
        return this.prisma.$transaction(async (tx) => {
            const current = await tx.tag.findUniqueOrThrow({
                where: { name },
            });
            const parentName =
                data.parentName !== undefined
                    ? data.parentName
                    : current.parentName;
            const groupId =
                data.groupName !== undefined
                    ? await this.groupIdFor(tx, parentName, data.groupName)
                    : undefined;
            // Children, groups and the setup/ingredient join tables reference
            // the name with ON UPDATE CASCADE: a rename follows on its own.
            const tag = await tx.tag.update({
                where: { name },
                data: {
                    ...(data.name !== undefined && { name: data.name }),
                    ...(data.parentName !== undefined && {
                        parentName: data.parentName,
                    }),
                    ...(groupId !== undefined && { groupId }),
                },
                select: TAG_SELECT,
            });
            if (data.name !== undefined && data.name !== name) {
                // Saved views keep tag names in a plain array.
                await tx.$executeRaw`
                    UPDATE "SetupView"
                    SET "tagNames" = array_replace("tagNames", ${name}, ${data.name})
                    WHERE ${name} = ANY("tagNames")
                `;
            }
            await this.deleteEmptyGroups(tx);
            return tag;
        });
    }

    async delete(name: string): Promise<void> {
        await this.prisma.$transaction(async (tx) => {
            const tag = await tx.tag.findUniqueOrThrow({ where: { name } });
            await tx.tag.updateMany({
                where: { parentName: name },
                data: { parentName: tag.parentName, groupId: null },
            });
            await tx.$executeRaw`
                UPDATE "SetupView"
                SET "tagNames" = array_remove("tagNames", ${name})
                WHERE ${name} = ANY("tagNames")
            `;
            // Join rows and the tag's own groups go with it (ON DELETE
            // CASCADE).
            await tx.tag.delete({ where: { name } });
            await this.deleteEmptyGroups(tx);
        });
    }

    updateGroup(id: string, data: TagGroupUpdate): Promise<TagGroup> {
        return this.prisma.tagGroup.update({ where: { id }, data });
    }

    /** The id of `groupName` under `parentName`, creating the group if new. */
    private async groupIdFor(
        tx: Tx,
        parentName: string | null,
        groupName: string | null,
    ): Promise<string | null> {
        if (groupName === null) return null;
        // `findFirst`: a compound unique cannot be looked up with a null.
        const existing = await tx.tagGroup.findFirst({
            where: { parentName, name: groupName },
            select: { id: true },
        });
        if (existing) return existing.id;
        const position = await tx.tagGroup.count({ where: { parentName } });
        const created = await tx.tagGroup.create({
            data: { parentName, name: groupName, position },
            select: { id: true },
        });
        return created.id;
    }

    private async deleteEmptyGroups(tx: Tx): Promise<void> {
        await tx.tagGroup.deleteMany({ where: { tags: { none: {} } } });
    }
}
