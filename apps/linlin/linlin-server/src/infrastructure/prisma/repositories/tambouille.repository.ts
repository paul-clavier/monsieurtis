import type { TambouilleRepository } from "@/domain/tambouille/tambouille.repository";
import { Prisma } from "@/infrastructure/prisma/generated/client";
import { PrismaService } from "@/infrastructure/prisma/prisma.service";
import type { Setup } from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import {
    Tambouille,
    TambouilleCreate,
    TambouilleFilters,
    TambouilleRelations,
    TambouilleUpdate,
} from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import { PrismaCommonRepository } from "@monsieurtis/prisma";
import { Injectable } from "@nestjs/common";
import { mapSetup } from "./setup.repository";

type TambouilleRow = Prisma.TambouilleModel;
type TambouilleSetupRow = Prisma.TambouilleSetupModel & {
    setup: Prisma.SetupModel;
};

/** `YYYY-MM-DD` ⇄ the `DATE` column (read back as UTC midnight). */
const toDate = (day: string): Date => new Date(`${day}T00:00:00.000Z`);
const toDay = (date: Date): string => date.toISOString().slice(0, 10);

const mapTambouille = (row: TambouilleRow): Tambouille => ({
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    date: toDay(row.date),
});

const toSetupLinks = (setupIds: string[]) =>
    setupIds.map((setupId, position) => ({ setupId, position }));

@Injectable()
export class PrismaTambouilleRepository
    extends PrismaCommonRepository<
        Tambouille,
        TambouilleRow,
        TambouilleRelations,
        TambouilleFilters,
        Prisma.TambouilleWhereInput,
        TambouilleCreate,
        TambouilleUpdate
    >
    implements TambouilleRepository
{
    constructor(private readonly prisma: PrismaService) {
        super();
    }

    protected get delegate() {
        return this.prisma.tambouille;
    }

    protected mapBase = mapTambouille;

    protected readonly relations = {
        setups: {
            include: {
                setups: {
                    orderBy: { position: "asc" as const },
                    include: { setup: true },
                },
            },
            map: (rows: TambouilleSetupRow[]): Setup[] =>
                rows.map((row) => mapSetup(row.setup)),
        },
    };

    protected readonly filters = {
        ownerId: (ownerId: string) => ({ ownerId }),
    };

    override async create({
        setupIds,
        date,
        ...data
    }: TambouilleCreate): Promise<string> {
        const row = await this.prisma.tambouille.create({
            data: {
                ...data,
                date: toDate(date),
                setups: { create: toSetupLinks(setupIds) },
            },
            select: { id: true },
        });
        return row.id;
    }

    override async update(
        id: string,
        { setupIds, date, ...data }: TambouilleUpdate,
    ): Promise<string> {
        const row = await this.prisma.tambouille.update({
            where: { id },
            data: {
                ...data,
                ...(date !== undefined && { date: toDate(date) }),
                ...(setupIds !== undefined && {
                    setups: {
                        deleteMany: {},
                        create: toSetupLinks(setupIds),
                    },
                }),
            },
            select: { id: true },
        });
        return row.id;
    }

    override createMany(): Promise<string[]> {
        throw new Error("Not supported: create tambouilles one by one");
    }

    override updateMany(): Promise<string[]> {
        throw new Error("Not supported: update tambouilles one by one");
    }
}
