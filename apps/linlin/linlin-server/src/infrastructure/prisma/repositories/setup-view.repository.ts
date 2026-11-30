import type { SetupViewRepository } from "@/domain/setup-view/setup-view.repository";
import { Prisma } from "@/infrastructure/prisma/generated/client";
import { PrismaService } from "@/infrastructure/prisma/prisma.service";
import {
    SetupScope,
    SetupView,
    SetupViewFilters,
    TagMatch,
} from "@monsieurtis/linlin-interfaces/domain/setup-view.entity";
import { PrismaCommonRepository } from "@monsieurtis/prisma";
import { Injectable } from "@nestjs/common";

export type SetupViewRow = Prisma.SetupViewModel;

export const mapSetupView = (row: SetupViewRow): SetupView => ({
    id: row.id,
    ownerId: row.ownerId,
    name: row.name,
    query: row.query,
    tagNames: row.tagNames,
    match: row.match as TagMatch,
    scope: row.scope as SetupScope,
});

@Injectable()
export class PrismaSetupViewRepository
    extends PrismaCommonRepository<
        SetupView,
        SetupViewRow,
        Record<string, never>,
        SetupViewFilters,
        Prisma.SetupViewWhereInput
    >
    implements SetupViewRepository
{
    constructor(private readonly prisma: PrismaService) {
        super();
    }

    protected get delegate() {
        return this.prisma.setupView;
    }

    protected mapBase = mapSetupView;

    protected readonly filters = {
        ownerId: (ownerId: string) => ({ ownerId }),
    };

    async reassignOwner(fromOwnerId: string, toOwnerId: string) {
        const { count } = await this.prisma.setupView.updateMany({
            where: { ownerId: fromOwnerId },
            data: { ownerId: toOwnerId },
        });
        return count;
    }
}
