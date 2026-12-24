import { assertSignedIn, viewerId, type Viewer } from "@/domain/auth/viewer";
import { IngredientNotFoundError } from "@/domain/ingredient/ingredient.error";
import type { IngredientRepository } from "@/domain/ingredient/ingredient.repository";
import {
    INGREDIENT_REPOSITORY,
    PHOTO_STORAGE,
    SETUP_REPOSITORY,
    TAG_REPOSITORY,
} from "@/domain/injection-tokens";
import type { PhotoStorage } from "@/domain/setup-photo/photo-storage.client";
import type { TagRepository } from "@/domain/tag/tag.repository";
import type { Page, PageQuery, Query } from "@monsieurtis/core";
import {
    Setup,
    SetupBlockCreate,
    SetupBlockWithSubSetup,
    SetupCreate,
    SetupFilters,
    SetupRelations,
    SetupUpdate,
    SetupWithIngredientsAndBlocks,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import { TagTree } from "@monsieurtis/linlin-interfaces/domain/tag-tree";
import type {
    SetupBlockDTO,
    SetupCreateDTO,
    SetupUpdateDTO,
} from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { Inject, Injectable } from "@nestjs/common";
import { assertCanEdit, canView, isOwner } from "./setup.access";
import {
    InvalidSubSetupVisibilityError,
    SetupAlreadyExistsError,
    SetupCycleError,
    SetupHasPrivateDescendantsError,
    SetupNotFoundError,
    SetupUsedByPublicSetupsError,
} from "./setup.error";
import type { SetupRepository } from "./setup.repository";

type SetupSort = Extract<keyof Setup, string>;
type ClientFilters = Partial<Omit<SetupFilters, "visibleTo" | "tagsEach">>;

export type CreateSetupPort = SetupCreateDTO & { publishDescendants: boolean };
export type UpdateSetupPort = SetupUpdateDTO;

const flattenSetups = (data: SetupCreate[]): SetupCreate[] =>
    data.flatMap((setup) => [setup, ...flattenSetups(setup.newSubSetups)]);

/** Ids of the existing setups that `blocks` show. */
const shownSetupIds = (blocks: SetupBlockCreate[]): string[] =>
    blocks.flatMap((block) =>
        block.kind === "setup" ? [block.subSetupId] : [],
    );

/** DTO block → domain block, field by field. */
const toTextOrRecipeBlock = (
    block: Exclude<SetupBlockDTO, { kind: "newSetup" }>,
): Exclude<SetupBlockCreate, { kind: "newSetup" }> =>
    block.kind === "text"
        ? { kind: "text", title: block.title, body: block.body }
        : { kind: "setup", subSetupId: block.subSetupId };

/** Setup relations that point at other setups and must be access-filtered. */
const SETUP_LINKS = ["subSetups", "parentSetups"] as const;

/**
 * Setup use cases. Every method takes the {@link Viewer}: reads only ever
 * return setups the viewer may see (see `setup.access.ts`), writes are
 * owner-only, and the "public setups only contain public setups" invariant
 * is checked here (and backstopped by DB triggers).
 */
@Injectable()
export class SetupUseCases {
    constructor(
        @Inject(SETUP_REPOSITORY)
        private readonly repository: SetupRepository,
        @Inject(PHOTO_STORAGE)
        private readonly photoStorage: PhotoStorage,
        @Inject(INGREDIENT_REPOSITORY)
        private readonly ingredientRepository: IngredientRepository,
        @Inject(TAG_REPOSITORY)
        private readonly tagRepository: TagRepository,
    ) {}

    // ---- reads -----------------------------------------------------------

    async getOne<K extends keyof SetupRelations = never>(
        viewer: Viewer,
        id: string,
        query?: { include?: ReadonlyArray<K> },
    ): Promise<(Setup & Pick<SetupRelations, K>) | null> {
        const setup = await this.repository.getOne(id, query);
        if (!setup || !canView(viewer, setup)) return null;
        return this.hideUnreadableLinks(viewer, setup);
    }

    /**
     * Every sub-setup of `id` the viewer can read, at any depth, each once,
     * with what it takes to write it out. `null` when `id` is unreadable.
     */
    async getDescendants(
        viewer: Viewer,
        id: string,
    ): Promise<SetupWithIngredientsAndBlocks[] | null> {
        const setup = await this.repository.getOne(id);
        if (!setup || !canView(viewer, setup)) return null;
        const ids = (await this.repository.findDescendants([id]))
            .filter((descendant) => canView(viewer, descendant))
            .map((descendant) => descendant.id);
        if (ids.length === 0) return [];
        const descendants = await this.repository.getAll({
            filters: [{ ids }],
            include: ["ingredients", "blocks"],
        });
        return descendants.map((descendant) =>
            this.hideUnreadableLinks(viewer, descendant),
        );
    }

    async getAll<K extends keyof SetupRelations = never>(
        viewer: Viewer,
        query: Query<ClientFilters, SetupSort, K> = {},
    ): Promise<Array<Setup & Pick<SetupRelations, K>>> {
        const setups = await this.repository.getAll(
            await this.scoped(viewer, query),
        );
        return setups.map((setup) => this.hideUnreadableLinks(viewer, setup));
    }

    async getPage<K extends keyof SetupRelations = never>(
        viewer: Viewer,
        query: PageQuery<ClientFilters, SetupSort, K>,
    ): Promise<Page<Setup & Pick<SetupRelations, K>>> {
        const page = await this.repository.getPage(
            await this.scoped(viewer, query),
        );
        return {
            ...page,
            items: page.items.map((setup) =>
                this.hideUnreadableLinks(viewer, setup),
            ),
        };
    }

    // ---- writes ----------------------------------------------------------

    async create(viewer: Viewer, port: CreateSetupPort): Promise<string> {
        assertSignedIn(viewer);
        const tree = this.toSetupCreate(port, viewer.userId, null);
        const nodes = flattenSetups([tree]);

        await this.assertNamesAvailable(nodes.map((node) => node.name));
        await this.assertIngredientsExist(
            nodes.flatMap((node) =>
                node.ingredients.map((item) => item.ingredientId),
            ),
        );

        // Existing setups linked anywhere in the tree must be readable.
        const linked = await this.getReadable(
            viewer,
            nodes.flatMap((node) => node.subSetupIds),
        );

        // Existing setups linked under a *public* node must end up public.
        const linkedUnderPublic = new Set(
            nodes
                .filter((node) => node.isPublic)
                .flatMap((node) => node.subSetupIds),
        );
        const alsoPublish = await this.privateClosure(
            viewer,
            linked.filter((setup) => linkedUnderPublic.has(setup.id)),
            port.publishDescendants,
        );

        return this.repository.create(tree, { alsoPublish });
    }

    async update(
        viewer: Viewer,
        id: string,
        { publishDescendants, ...dto }: UpdateSetupPort,
    ): Promise<string> {
        assertSignedIn(viewer);
        const existing = await this.repository.getOne(id, {
            include: ["subSetups", "parentSetups"],
        });
        if (!existing) throw new SetupNotFoundError({ id });
        assertCanEdit(viewer, existing);
        const data = this.toSetupUpdate(dto);

        if (data.name !== undefined) {
            await this.assertNamesAvailable([data.name], id);
        }
        if (data.ingredients !== undefined) {
            await this.assertIngredientsExist(
                data.ingredients.map((item) => item.ingredientId),
            );
        }

        let subSetups = existing.subSetups;
        if (data.subSetupIds !== undefined) {
            // Links the viewer cannot see (someone else's setup made private
            // after it was linked) are not in their form: keep them.
            const hidden = existing.subSetups.filter(
                (setup) => !canView(viewer, setup),
            );
            const visibleIds = [...new Set(data.subSetupIds)].filter(
                (childId) => !hidden.some((setup) => setup.id === childId),
            );
            subSetups = [
                ...hidden,
                ...(await this.getReadable(viewer, visibleIds)),
            ];
            await this.assertNoCycle(id, visibleIds);
            data.subSetupIds = subSetups.map((setup) => setup.id);
            // Their blocks too, at the end.
            data.blocks = [
                ...(data.blocks ?? []).filter(
                    (block) =>
                        block.kind === "text" ||
                        !hidden.some((setup) => setup.id === block.subSetupId),
                ),
                ...hidden.map((setup) => ({
                    kind: "setup" as const,
                    subSetupId: setup.id,
                })),
            ];
        }

        const willBePublic = data.isPublic ?? existing.isPublic;
        let alsoPublish: string[] = [];
        if (willBePublic) {
            // Covers both "becomes public" and "public, links new setups".
            alsoPublish = await this.privateClosure(
                viewer,
                subSetups,
                publishDescendants,
            );
        }
        if (data.isPublic === false && existing.isPublic) {
            const publicParents = existing.parentSetups.filter(
                (parent) => parent.isPublic,
            );
            if (publicParents.length > 0) {
                throw new SetupUsedByPublicSetupsError(publicParents);
            }
        }

        return this.repository.update(id, data, { alsoPublish });
    }

    async delete(viewer: Viewer, id: string): Promise<string> {
        assertSignedIn(viewer);
        const setup = await this.repository.getOne(id, { include: ["photos"] });
        if (!setup) throw new SetupNotFoundError({ id });
        assertCanEdit(viewer, setup);

        const deletedId = await this.repository.delete(id);
        await this.photoStorage.delete(setup.photos.map((photo) => photo.key));
        return deletedId;
    }

    // ---- helpers ---------------------------------------------------------

    /**
     * Restricts a list query to what the viewer may read. Filters are OR-ed
     * branches of AND-ed keys, so the scope is added to every branch. Tag
     * filters also match the tags below the requested ones.
     */
    private async scoped<Q extends Query<ClientFilters, SetupSort, unknown>>(
        viewer: Viewer,
        query: Q,
    ): Promise<Q & { filters: Partial<SetupFilters>[] }> {
        const visibleTo = viewerId(viewer);
        const branches: ClientFilters[] = query.filters?.length
            ? query.filters
            : [{}];
        const filtersOnTags = branches.some(
            (branch) => branch.tagsAll?.length || branch.tagsAny?.length,
        );
        const tree = filtersOnTags
            ? new TagTree({
                  tags: await this.tagRepository.getAll(),
                  groups: [],
              })
            : null;
        return {
            ...query,
            filters: branches.map(({ tagsAll, tagsAny, ...branch }) => {
                const each = [
                    ...(tagsAll ?? []).map((name) => [name]),
                    ...(tagsAny?.length ? [tagsAny] : []),
                ].map((names) =>
                    names.flatMap((name) => tree?.subtreeOf(name) ?? [name]),
                );
                return {
                    ...branch,
                    ...(each.length > 0 && { tagsEach: each }),
                    visibleTo,
                };
            }),
        };
    }

    private hideUnreadableLinks<T extends Setup>(viewer: Viewer, setup: T): T {
        const result: Record<string, unknown> = { ...(setup as object) };
        for (const key of SETUP_LINKS) {
            const links = result[key];
            if (Array.isArray(links)) {
                result[key] = (links as Setup[]).filter((link) =>
                    canView(viewer, link),
                );
            }
        }
        if (Array.isArray(result.blocks)) {
            result.blocks = (result.blocks as SetupBlockWithSubSetup[]).filter(
                (block) =>
                    block.kind === "text" || canView(viewer, block.subSetup),
            );
        }
        return result as unknown as T;
    }

    /**
     * DTO tree → domain tree: owner stamped, visibility resolved. Fields are
     * copied one by one so nothing else in the request reaches persistence.
     */
    private toSetupCreate(
        dto: SetupCreateDTO,
        ownerId: string,
        parentIsPublic: boolean | null,
    ): SetupCreate {
        if (parentIsPublic && dto.isPublic === false) {
            throw new InvalidSubSetupVisibilityError(dto.label);
        }
        const isPublic = dto.isPublic ?? parentIsPublic ?? false;
        const newSubSetups: SetupCreate[] = [];
        const blocks = dto.blocks.map((block): SetupBlockCreate => {
            if (block.kind !== "newSetup") return toTextOrRecipeBlock(block);
            newSubSetups.push(
                this.toSetupCreate(block.setup, ownerId, isPublic),
            );
            return {
                kind: "newSetup",
                newSubSetupIndex: newSubSetups.length - 1,
            };
        });
        return {
            name: dto.name,
            label: dto.label,
            cookingDuration: dto.cookingDuration,
            heatingDuration: dto.heatingDuration,
            restDuration: dto.restDuration ?? 0,
            capacity: dto.capacity,
            ownerId,
            isPublic,
            // Top-level setups are dishes unless said otherwise; sub-setups
            // created along with them are components.
            isRoot: dto.isRoot ?? parentIsPublic === null,
            sourceUrl: dto.sourceUrl ?? null,
            tagNames: dto.tagNames,
            ingredients: dto.ingredients.map((item) => ({
                ingredientId: item.ingredientId,
                quantity: item.quantity,
                unit: item.unit,
            })),
            blocks,
            subSetupIds: shownSetupIds(blocks),
            newSubSetups,
        };
    }

    /**
     * DTO → domain update, field by field so nothing else in the request
     * reaches persistence. `undefined` keeps the current value.
     */
    private toSetupUpdate(
        dto: Omit<SetupUpdateDTO, "publishDescendants">,
    ): SetupUpdate {
        const blocks = dto.blocks?.map(toTextOrRecipeBlock);
        return {
            name: dto.name,
            label: dto.label,
            cookingDuration: dto.cookingDuration,
            heatingDuration: dto.heatingDuration,
            restDuration: dto.restDuration,
            capacity: dto.capacity,
            isPublic: dto.isPublic,
            isRoot: dto.isRoot,
            sourceUrl: dto.sourceUrl,
            tagNames: dto.tagNames,
            ingredients: dto.ingredients?.map((item) => ({
                ingredientId: item.ingredientId,
                quantity: item.quantity,
                unit: item.unit,
            })),
            blocks,
            subSetupIds: blocks && shownSetupIds(blocks),
        };
    }

    /** Linking `childIds` under `id` must not make `id` its own descendant. */
    private async assertNoCycle(id: string, childIds: string[]): Promise<void> {
        if (childIds.length === 0) return;
        if (childIds.includes(id)) throw new SetupCycleError();
        const below = await this.repository.findDescendants(childIds);
        if (below.some((setup) => setup.id === id)) {
            throw new SetupCycleError();
        }
    }

    /** Fetches setups by id; unknown or unreadable ids are not-found. */
    private async getReadable(viewer: Viewer, ids: string[]): Promise<Setup[]> {
        const uniqueIds = [...new Set(ids)];
        const setups = await Promise.all(
            uniqueIds.map((id) => this.repository.getOne(id)),
        );
        return setups.map((setup, index) => {
            if (!setup || !canView(viewer, setup)) {
                throw new SetupNotFoundError({ id: uniqueIds[index] });
            }
            return setup;
        });
    }

    /**
     * Private setups among `roots` and everything below them: what must be
     * published for `roots` to sit under a public setup. Returns their ids
     * when `publish` is set and the viewer owns them all; throws otherwise.
     *
     * Descendants of an already-public setup are public by invariant, so
     * only the private roots need walking.
     */
    private async privateClosure(
        viewer: Viewer,
        roots: Setup[],
        publish: boolean,
    ): Promise<string[]> {
        const privateRoots = roots.filter((setup) => !setup.isPublic);
        if (privateRoots.length === 0) return [];

        const descendants = await this.repository.findDescendants(
            privateRoots.map((setup) => setup.id),
        );
        const byId = new Map(
            [...privateRoots, ...descendants]
                .filter((setup) => !setup.isPublic)
                .map((setup) => [setup.id, setup]),
        );
        const closure = [...byId.values()];
        const own = closure.filter((setup) => isOwner(viewer, setup));
        const foreignCount = closure.length - own.length;

        if (!publish || foreignCount > 0) {
            throw new SetupHasPrivateDescendantsError(own, foreignCount);
        }
        return closure.map((setup) => setup.id);
    }

    private async assertIngredientsExist(ids: string[]): Promise<void> {
        const uniqueIds = [...new Set(ids)];
        if (uniqueIds.length === 0) return;
        const found = new Set(
            (
                await this.ingredientRepository.getAll({
                    filters: [{ ids: uniqueIds }],
                })
            ).map((ingredient) => ingredient.id),
        );
        const missing = uniqueIds.find((id) => !found.has(id));
        if (missing) throw new IngredientNotFoundError({ id: missing });
    }

    /**
     * Slugs are unique across all users. The conflict error names the slug
     * the caller sent, so it reveals no more than "taken".
     */
    private async assertNamesAvailable(
        names: string[],
        exceptId?: string,
    ): Promise<void> {
        const seen = new Set<string>();
        for (const name of names) {
            if (seen.has(name)) throw new SetupAlreadyExistsError(name);
            seen.add(name);
        }
        if (names.length === 0) return;
        const existing = await this.repository.getAll({
            filters: names.map((name) => ({ name })),
        });
        const conflict = existing.find((setup) => setup.id !== exceptId);
        if (conflict) throw new SetupAlreadyExistsError(conflict.name);
    }
}
