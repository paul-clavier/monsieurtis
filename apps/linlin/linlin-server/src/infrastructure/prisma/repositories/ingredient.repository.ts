import type { IngredientRepository } from "@/domain/ingredient/ingredient.repository";
import { Prisma } from "@/infrastructure/prisma/generated/client";
import { PrismaService } from "@/infrastructure/prisma/prisma.service";
import { identity } from "@monsieurtis/core";
import {
    Ingredient,
    IngredientCreate,
    IngredientFilters,
    IngredientRelations,
    IngredientUpdate,
} from "@monsieurtis/linlin-interfaces/domain/ingredient.entity";
import { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { PrismaCommonRepository } from "@monsieurtis/prisma";
import { Injectable } from "@nestjs/common";

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export type IngredientRow = Prisma.IngredientGetPayload<{}>;
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
type TagRow = Prisma.TagGetPayload<{}>;

const mapIngredient = (row: IngredientRow): Ingredient => ({
    id: row.id,
    name: row.name,
    label: row.label,
    labelFr: row.labelFr,
    defaultUnit: row.defaultUnit,
});

@Injectable()
export class PrismaIngredientRepository
    extends PrismaCommonRepository<
        Ingredient,
        IngredientRow,
        IngredientRelations,
        IngredientFilters,
        Prisma.IngredientWhereInput,
        IngredientCreate,
        IngredientUpdate
    >
    implements IngredientRepository
{
    constructor(private readonly prisma: PrismaService) {
        super();
    }

    protected get delegate() {
        return this.prisma.ingredient;
    }

    protected mapBase = mapIngredient;

    protected readonly relations = {
        tags: {
            include: { tags: true },
            map: (rows: TagRow[]) => rows.map(identity<Tag, TagRow>),
        },
        setupCount: {
            include: { _count: { select: { setups: true } } },
            pick: (row: { _count: { setups: number } }) => row._count.setups,
            map: (count: number) => count,
        },
    };

    protected readonly filters = {
        search: (q: string) => ({
            OR: [
                { name: { contains: q, mode: "insensitive" as const } },
                { label: { contains: q, mode: "insensitive" as const } },
                { labelFr: { contains: q, mode: "insensitive" as const } },
            ],
        }),
        name: (name: string) => ({ name }),
        ids: (ids: string[]) => ({ id: { in: ids } }),
    };

    override async create({
        tagNames,
        ...scalars
    }: IngredientCreate): Promise<string> {
        const row = await this.prisma.ingredient.create({
            data: { ...scalars, tags: this.connectTags(tagNames) },
            select: { id: true },
        });
        return row.id;
    }

    override async createMany(data: IngredientCreate[]): Promise<string[]> {
        const rows = await this.prisma.$transaction(
            data.map(({ tagNames, ...scalars }) =>
                this.prisma.ingredient.create({
                    data: { ...scalars, tags: this.connectTags(tagNames) },
                    select: { id: true },
                }),
            ),
        );
        return rows.map((row) => row.id);
    }

    override async update(
        id: string,
        { tagNames, ...scalars }: IngredientUpdate,
    ): Promise<string> {
        const row = await this.prisma.ingredient.update({
            where: { id },
            data: {
                ...scalars,
                ...(tagNames && {
                    tags: { set: [], ...this.connectTags(tagNames) },
                }),
            },
            select: { id: true },
        });
        return row.id;
    }

    private connectTags(tagNames: string[]) {
        return {
            connectOrCreate: [...new Set(tagNames)].map((name) => ({
                where: { name },
                create: { name },
            })),
        };
    }
}
