import { assertSignedIn, type Viewer } from "@/domain/auth/viewer";
import { SETUP_VIEW_REPOSITORY } from "@/domain/injection-tokens";
import type { Query } from "@monsieurtis/core";
import {
    SetupView,
    SetupViewCreate,
} from "@monsieurtis/linlin-interfaces/domain/setup-view.entity";
import { Inject, Injectable } from "@nestjs/common";
import { SetupViewNotFoundError } from "./setup-view.error";
import type { SetupViewRepository } from "./setup-view.repository";

export type SetupViewInput = Omit<SetupViewCreate, "ownerId">;

/** Saved views are personal: each user only ever sees and edits their own. */
@Injectable()
export class SetupViewUseCases {
    constructor(
        @Inject(SETUP_VIEW_REPOSITORY)
        private readonly repository: SetupViewRepository,
    ) {}

    async getAll(
        viewer: Viewer,
        query: Pick<
            Query<never, Extract<keyof SetupView, string>, never>,
            "sort"
        > = {},
    ): Promise<SetupView[]> {
        if (!viewer) return [];
        return this.repository.getAll({
            ...query,
            filters: [{ ownerId: viewer.userId }],
        });
    }

    async create(viewer: Viewer, data: SetupViewInput): Promise<string> {
        assertSignedIn(viewer);
        return this.repository.create({ ...data, ownerId: viewer.userId });
    }

    async update(
        viewer: Viewer,
        id: string,
        data: Partial<SetupViewInput>,
    ): Promise<string> {
        await this.getOwned(viewer, id);
        return this.repository.update(id, data);
    }

    async delete(viewer: Viewer, id: string): Promise<string> {
        await this.getOwned(viewer, id);
        return this.repository.delete(id);
    }

    private async getOwned(viewer: Viewer, id: string): Promise<SetupView> {
        assertSignedIn(viewer);
        const view = await this.repository.getOne(id);
        if (!view || view.ownerId !== viewer.userId) {
            throw new SetupViewNotFoundError({ id });
        }
        return view;
    }
}
