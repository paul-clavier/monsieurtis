import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import {
    SETUP_REPOSITORY,
    TAMBOUILLE_REPOSITORY,
} from "@/domain/injection-tokens";
import { canView } from "@/domain/setup/setup.access";
import { SetupNotFoundError } from "@/domain/setup/setup.error";
import type { SetupRepository } from "@/domain/setup/setup.repository";
import {
    Tambouille,
    TambouilleWithSetups,
    TambouilleWithSetupsAndPlan,
} from "@monsieurtis/linlin-interfaces/domain/tambouille.entity";
import type {
    TambouilleCreateDTO,
    TambouilleUpdateDTO,
} from "@monsieurtis/linlin-interfaces/dto/tambouille.dto";
import { Inject, Injectable } from "@nestjs/common";
import { TambouilleNotFoundError } from "./tambouille.error";
import { buildTambouillePlan } from "./tambouille.plan";
import type { TambouilleRepository } from "./tambouille.repository";

/**
 * Tambouilles (cook-ups) are personal: each user only ever sees and edits
 * their own. Their setups must be readable by the owner when picked; a setup
 * made unreadable later (its author made it private) is left out.
 */
@Injectable()
export class TambouilleUseCases {
    constructor(
        @Inject(TAMBOUILLE_REPOSITORY)
        private readonly repository: TambouilleRepository,
        @Inject(SETUP_REPOSITORY)
        private readonly setupRepository: SetupRepository,
    ) {}

    /** The viewer's tambouilles, latest date first. */
    async getAll(viewer: Viewer): Promise<TambouilleWithSetups[]> {
        if (!viewer) return [];
        const tambouilles = await this.repository.getAll({
            filters: [{ ownerId: viewer.userId }],
            sort: { field: "date", direction: "DESC" },
            include: ["setups"],
        });
        return tambouilles.map((tambouille) => ({
            ...tambouille,
            setups: tambouille.setups.filter((setup) => canView(viewer, setup)),
        }));
    }

    /** One of the viewer's tambouilles, with its shopping and cooking lists. */
    async getOne(
        viewer: Viewer,
        id: string,
    ): Promise<TambouilleWithSetupsAndPlan> {
        const tambouille = await this.getOwned(viewer, id);
        const setups = tambouille.setups.filter((setup) =>
            canView(viewer, setup),
        );
        const pickedIds = setups.map((setup) => setup.id);
        const descendants =
            await this.setupRepository.findDescendants(pickedIds);
        const planSetups = await this.setupRepository.getAll({
            filters: [
                {
                    ids: [...pickedIds, ...descendants.map((s) => s.id)],
                    visibleTo: viewer!.userId,
                },
            ],
            include: ["ingredients", "subSetups", "blocks"],
        });
        return {
            ...tambouille,
            setups,
            plan: buildTambouillePlan(pickedIds, planSetups),
        };
    }

    async create(viewer: Viewer, data: TambouilleCreateDTO): Promise<string> {
        assertSignedIn(viewer);
        await this.assertReadable(viewer, data.setupIds);
        return this.repository.create({ ...data, ownerId: viewer.userId });
    }

    async update(
        viewer: Viewer,
        id: string,
        data: TambouilleUpdateDTO,
    ): Promise<string> {
        await this.getOwned(viewer, id);
        if (data.setupIds) await this.assertReadable(viewer, data.setupIds);
        return this.repository.update(id, data);
    }

    async delete(viewer: Viewer, id: string): Promise<string> {
        await this.getOwned(viewer, id);
        return this.repository.delete(id);
    }

    private async getOwned(
        viewer: Viewer,
        id: string,
    ): Promise<TambouilleWithSetups> {
        assertSignedIn(viewer);
        const tambouille = await this.repository.getOne(id, {
            include: ["setups"],
        });
        if (!tambouille || tambouille.ownerId !== viewer.userId) {
            throw new TambouilleNotFoundError({ id });
        }
        return tambouille;
    }

    private async assertReadable(viewer: Viewer, ids: string[]) {
        const readable = await this.setupRepository.getAll({
            filters: [{ ids, visibleTo: viewer?.userId ?? null }],
        });
        const found = new Set(readable.map((setup) => setup.id));
        const missing = ids.find((setupId) => !found.has(setupId));
        if (missing) throw new SetupNotFoundError({ id: missing });
    }
}

export type { Tambouille };
