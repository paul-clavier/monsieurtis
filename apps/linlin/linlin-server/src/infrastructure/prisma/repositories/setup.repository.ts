import { SetupVisibilityConflictError } from "@/domain/setup/setup.error";
import type {
    SetupRepository,
    SetupWriteOptions,
} from "@/domain/setup/setup.repository";
import { Prisma } from "@/infrastructure/prisma/generated/client";
import { PrismaService } from "@/infrastructure/prisma/prisma.service";
import { identity } from "@monsieurtis/core";
import {
    Setup,
    SetupBlockCreate,
    SetupBlockWithSubSetup,
    SetupCreate,
    SetupFilters,
    SetupIngredientWithIngredient,
    SetupRelations,
    SetupUpdate,
    SetupVisibility,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { PrismaCommonRepository } from "@monsieurtis/prisma";
import { Injectable } from "@nestjs/common";
import { mapSetupPhoto, SetupPhotoRow } from "./setup-photo.repository";

type SetupRow = Prisma.SetupModel;
type SetupIngredientRow = Prisma.SetupIngredientGetPayload<{
    include: { ingredient: true };
}>;
type TagRow = Prisma.TagModel;
type SetupBlockRow = Prisma.SetupBlockGetPayload<{
    include: { subSetup: true };
}>;

export const mapSetup = (row: SetupRow): Setup => ({
    id: row.id,
    name: row.name,
    label: row.label,
    cookingDuration: row.cookingDuration,
    heatingDuration: row.heatingDuration,
    restDuration: row.restDuration,
    capacity: row.capacity,
    ownerId: row.ownerId,
    isPublic: row.isPublic,
    isRoot: row.isRoot,
    sourceUrl: row.sourceUrl,
});

/**
 * The visibility triggers (migration add_setup_ownership) raise
 * `check_violation` (SQLSTATE 23514). They are deferred, so the error
 * surfaces at commit, wrapped by the Prisma driver adapter in `cause` (which
 * drops the constraint name). "Setup" has no other CHECK constraint, so on a
 * setup write 23514 means the visibility invariant.
 */
const CHECK_VIOLATION = "23514";

const isVisibilityViolation = (error: unknown): boolean => {
    let current: unknown = error;
    for (let depth = 0; current && depth < 5; depth++) {
        const { code, originalCode, cause } = current as {
            code?: unknown;
            originalCode?: unknown;
            cause?: unknown;
        };
        if (code === CHECK_VIOLATION || originalCode === CHECK_VIOLATION) {
            return true;
        }
        current = cause;
    }
    return false;
};

const translateErrors = async <T>(write: () => Promise<T>): Promise<T> => {
    try {
        return await write();
    } catch (error) {
        if (isVisibilityViolation(error)) {
            throw new SetupVisibilityConflictError();
        }
        throw error;
    }
};

/** A setup's ingredients, in list order: `position` is the index. */
const toIngredientRows = (ingredients: SetupCreate["ingredients"]) =>
    ingredients.map(({ ingredientId, quantity, unit }, position) => ({
        ingredient: { connect: { id: ingredientId } },
        quantity,
        unit,
        position,
    }));

export const mapSetupBlock = (row: SetupBlockRow): SetupBlockWithSubSetup => {
    const base = { id: row.id, setupId: row.setupId, position: row.position };
    if (row.kind === "setup" && row.subSetupId && row.subSetup) {
        return {
            ...base,
            kind: "setup",
            subSetupId: row.subSetupId,
            subSetup: mapSetup(row.subSetup),
        };
    }
    return {
        ...base,
        kind: "text",
        title: row.title ?? "",
        body: row.body ?? "",
    };
};

/** A setup's blocks, in reading order: `position` is the index. */
const toBlockRows = (
    blocks: Exclude<SetupBlockCreate, { kind: "newSetup" }>[],
): Prisma.SetupBlockCreateWithoutSetupInput[] =>
    blocks.map((block, position) =>
        block.kind === "text"
            ? { kind: "text", title: block.title, body: block.body, position }
            : {
                  kind: "setup",
                  subSetup: { connect: { id: block.subSetupId } },
                  position,
              },
    );

const insensitive = (value: string) => ({
    contains: value,
    mode: "insensitive" as const,
});

@Injectable()
export class PrismaSetupRepository
    extends PrismaCommonRepository<
        Setup,
        SetupRow,
        SetupRelations,
        SetupFilters,
        Prisma.SetupWhereInput,
        SetupCreate,
        SetupUpdate
    >
    implements SetupRepository
{
    constructor(private readonly prisma: PrismaService) {
        super();
    }

    protected get delegate() {
        return this.prisma.setup;
    }

    protected mapBase = mapSetup;

    protected readonly relations = {
        ingredients: {
            include: {
                ingredients: {
                    include: { ingredient: true },
                    orderBy: { position: "asc" as const },
                },
            },
            map: (rows: SetupIngredientRow[]) =>
                rows.map(
                    identity<SetupIngredientWithIngredient, SetupIngredientRow>,
                ),
        },
        blocks: {
            include: {
                blocks: {
                    include: { subSetup: true },
                    orderBy: { position: "asc" as const },
                },
            },
            map: (rows: SetupBlockRow[]) => rows.map(mapSetupBlock),
        },
        subSetups: {
            include: { subSetups: { orderBy: { label: "asc" as const } } },
            map: (rows: SetupRow[]) => rows.map(mapSetup),
        },
        parentSetups: {
            include: {
                parentSetups: {
                    orderBy: { label: "asc" as const },
                    include: {
                        photos: {
                            orderBy: { createdAt: "asc" as const },
                            take: 1,
                        },
                    },
                },
            },
            map: (rows: (SetupRow & { photos: SetupPhotoRow[] })[]) =>
                rows.map((row) => ({
                    ...mapSetup(row),
                    photos: row.photos.map(mapSetupPhoto),
                })),
        },
        tags: {
            include: { tags: { orderBy: { name: "asc" as const } } },
            map: (rows: TagRow[]) => rows.map(identity<Tag, TagRow>),
        },
        photos: {
            include: { photos: { orderBy: { createdAt: "asc" as const } } },
            map: (rows: SetupPhotoRow[]) => rows.map(mapSetupPhoto),
        },
    };

    protected readonly filters = {
        ids: (ids: string[]) => ({ id: { in: ids } }),
        name: (name: string) => ({ name }),
        search: (query: string) => ({
            OR: [
                { label: insensitive(query) },
                { blocks: { some: { body: insensitive(query) } } },
            ],
        }),
        tagsAll: (names: string[]) => ({
            AND: names.map((name) => ({ tags: { some: { name } } })),
        }),
        tagsAny: (names: string[]) => ({
            tags: { some: { name: { in: names } } },
        }),
        tagsEach: (lists: string[][]) => ({
            AND: lists.map((names) => ({
                tags: { some: { name: { in: names } } },
            })),
        }),
        root: (isRoot: boolean) => ({ isRoot }),
        visibility: (visibility: SetupVisibility) => ({
            isPublic: visibility === "public",
        }),
        visibleTo: (ownerId: string | null) =>
            ownerId === null
                ? { isPublic: true }
                : { OR: [{ isPublic: true }, { ownerId }] },
    };

    override create(
        data: SetupCreate,
        options: SetupWriteOptions = {},
    ): Promise<string> {
        return translateErrors(() =>
            this.prisma.$transaction(async (tx) => {
                const id = await this.createTree(tx, data);
                await this.publish(tx, options.alsoPublish);
                return id;
            }),
        );
    }

    override createMany(data: SetupCreate[]): Promise<string[]> {
        return translateErrors(() =>
            this.prisma.$transaction(async (tx) => {
                const ids: string[] = [];
                for (const setup of data) {
                    ids.push(await this.createTree(tx, setup));
                }
                return ids;
            }),
        );
    }

    override update(
        id: string,
        data: SetupUpdate,
        options: SetupWriteOptions = {},
    ): Promise<string> {
        return translateErrors(() =>
            this.prisma.$transaction(async (tx) => {
                const row = await tx.setup.update({
                    where: { id },
                    data: await this.toUpdateInput(tx, data),
                    select: { id: true },
                });
                await this.publish(tx, options.alsoPublish);
                return row.id;
            }),
        );
    }

    override updateMany(ids: string[], data: SetupUpdate): Promise<string[]> {
        return translateErrors(() => super.updateMany(ids, data));
    }

    async findDescendants(rootIds: string[]): Promise<Setup[]> {
        if (rootIds.length === 0) return [];
        // "_SetupSubSetups": "A" = sub-setup (child), "B" = parent.
        // UNION (not UNION ALL) makes the walk terminate on cycles.
        const rows = await this.prisma.$queryRaw<SetupRow[]>`
            WITH RECURSIVE descendant(id) AS (
                SELECT edge."A" FROM "_SetupSubSetups" edge
                WHERE edge."B" = ANY(${rootIds}::uuid[])
              UNION
                SELECT edge."A" FROM "_SetupSubSetups" edge
                JOIN descendant ON edge."B" = descendant.id
            )
            SELECT setup.* FROM "Setup" setup
            JOIN descendant ON setup.id = descendant.id
        `;
        return rows.map(mapSetup);
    }

    private async publish(
        tx: Prisma.TransactionClient,
        ids: string[] | undefined,
    ): Promise<void> {
        if (!ids?.length) return;
        await tx.setup.updateMany({
            where: { id: { in: ids } },
            data: { isPublic: true },
        });
    }

    /** Lists replace the current ones; `undefined` leaves a field as is. */
    private async toUpdateInput(
        tx: Prisma.TransactionClient,
        { tagNames, ingredients, blocks, subSetupIds, ...scalars }: SetupUpdate,
    ): Promise<Prisma.SetupUpdateInput> {
        if (tagNames?.length) {
            await tx.tag.createMany({
                data: [...new Set(tagNames)].map((name) => ({ name })),
                skipDuplicates: true,
            });
        }
        return {
            ...scalars,
            ...(tagNames && {
                tags: { set: [...new Set(tagNames)].map((name) => ({ name })) },
            }),
            ...(ingredients && {
                ingredients: {
                    deleteMany: {},
                    create: toIngredientRows(ingredients),
                },
            }),
            ...(subSetupIds && {
                subSetups: {
                    set: [...new Set(subSetupIds)].map((id) => ({ id })),
                },
            }),
            ...(blocks && {
                blocks: { deleteMany: {}, create: toBlockRows(blocks) },
            }),
        };
    }

    /** Its ingredient lines first: unlike its blocks, they don't cascade. */
    override async delete(id: string): Promise<string> {
        await this.prisma.$transaction([
            this.prisma.setupIngredient.deleteMany({ where: { setupId: id } }),
            this.prisma.setup.delete({ where: { id } }),
        ]);
        return id;
    }

    /**
     * Creates a setup after its new sub-setups (depth first), so that its
     * blocks can point at them.
     */
    private async createTree(
        tx: Prisma.TransactionClient,
        {
            tagNames,
            ingredients,
            blocks,
            subSetupIds,
            newSubSetups,
            ...scalars
        }: SetupCreate,
    ): Promise<string> {
        const childIds: string[] = [];
        for (const child of newSubSetups) {
            childIds.push(await this.createTree(tx, child));
        }
        const resolved = blocks.map((block) => {
            if (block.kind !== "newSetup") return block;
            const subSetupId = childIds[block.newSubSetupIndex];
            if (!subSetupId) {
                throw new Error(
                    `No new sub-setup at index ${block.newSubSetupIndex}`,
                );
            }
            return { kind: "setup" as const, subSetupId };
        });
        const row = await tx.setup.create({
            data: {
                ...scalars,
                tags: {
                    connectOrCreate: [...new Set(tagNames)].map((name) => ({
                        where: { name },
                        create: { name },
                    })),
                },
                ingredients: { create: toIngredientRows(ingredients) },
                subSetups: {
                    connect: [...new Set([...subSetupIds, ...childIds])].map(
                        (id) => ({ id }),
                    ),
                },
                blocks: { create: toBlockRows(resolved) },
            },
            select: { id: true },
        });
        return row.id;
    }
}
