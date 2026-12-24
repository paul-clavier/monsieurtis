/* eslint-disable @typescript-eslint/require-await -- in-memory fakes of async ports */
import type { Viewer } from "@/domain/auth/viewer";
import { IngredientNotFoundError } from "@/domain/ingredient/ingredient.error";
import type { IngredientRepository } from "@/domain/ingredient/ingredient.repository";
import type { PhotoStorage } from "@/domain/setup-photo/photo-storage.client";
import type { TagRepository } from "@/domain/tag/tag.repository";
import { AuthenticationRequiredError, ForbiddenError } from "@/utils/errors";
import type {
    Setup,
    SetupCreate,
    SetupFilters,
    SetupUpdate,
} from "@monsieurtis/linlin-interfaces/domain/setup.entity";
import type { Tag } from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import type { SetupCreateDTO } from "@monsieurtis/linlin-interfaces/dto/setup.dto";
import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
    InvalidSubSetupVisibilityError,
    SetupCycleError,
    SetupHasPrivateDescendantsError,
    SetupNotFoundError,
    SetupUsedByPublicSetupsError,
} from "./setup.error";
import type { SetupRepository, SetupWriteOptions } from "./setup.repository";
import { SetupUseCases } from "./setup.use-cases";

/**
 * In-memory SetupRepository. After every write it checks the same invariant
 * as the DB triggers, so a use case producing an invalid tree fails loudly.
 */
class FakeSetupRepository {
    setups = new Map<string, Setup>();
    /** parent id → child ids */
    edges = new Map<string, Set<string>>();
    /** setup id → its ingredients, as written */
    ingredients = new Map<string, SetupCreate["ingredients"]>();
    /** setup id → its blocks, as written (new sub-setups resolved) */
    blocks = new Map<string, NonNullable<SetupUpdate["blocks"]>>();

    seed(setup: Partial<Setup> & Pick<Setup, "label" | "ownerId">): Setup {
        const row: Setup = {
            id: randomUUID(),
            name: setup.label.toLowerCase().replace(/\W+/g, "-"),
            cookingDuration: 10,
            heatingDuration: 0,
            restDuration: 0,
            capacity: null,
            isPublic: false,
            isRoot: false,
            sourceUrl: null,
            ...setup,
        };
        this.setups.set(row.id, row);
        return row;
    }

    link(parent: Setup, child: Setup) {
        const children = this.edges.get(parent.id) ?? new Set<string>();
        children.add(child.id);
        this.edges.set(parent.id, children);
    }

    private children(id: string): Setup[] {
        return [...(this.edges.get(id) ?? [])].map((c) => this.setups.get(c)!);
    }

    private parents(id: string): Setup[] {
        return [...this.edges.entries()]
            .filter(([, children]) => children.has(id))
            .map(([parent]) => this.setups.get(parent)!);
    }

    private assertInvariant() {
        for (const setup of this.setups.values()) {
            if (!setup.isPublic) continue;
            for (const child of this.children(setup.id)) {
                if (!child.isPublic) {
                    throw new Error(
                        `INVARIANT: public ${setup.label} contains private ${child.label}`,
                    );
                }
            }
        }
    }

    private matches(setup: Setup, filter: Partial<SetupFilters>): boolean {
        if (filter.ids !== undefined && !filter.ids.includes(setup.id)) {
            return false;
        }
        if (filter.name !== undefined && setup.name !== filter.name) {
            return false;
        }
        if (
            filter.visibility !== undefined &&
            setup.isPublic !== (filter.visibility === "public")
        ) {
            return false;
        }
        if (
            filter.visibleTo !== undefined &&
            !setup.isPublic &&
            setup.ownerId !== filter.visibleTo
        ) {
            return false;
        }
        return true;
    }

    getOne = async (id: string, query?: { include?: readonly string[] }) => {
        const setup = this.setups.get(id);
        if (!setup) return null;
        const include = query?.include ?? [];
        return {
            ...setup,
            ...(include.includes("subSetups") && {
                subSetups: this.children(id),
            }),
            ...(include.includes("parentSetups") && {
                parentSetups: this.parents(id).map((p) => ({
                    ...p,
                    photos: [],
                })),
            }),
            ...(include.includes("photos") && { photos: [] }),
        };
    };

    getAll = async (query?: {
        filters?: Partial<SetupFilters>[];
        include?: readonly string[];
    }) => {
        const filters = query?.filters?.length ? query.filters : [{}];
        const rows = [...this.setups.values()].filter((setup) =>
            filters.some((filter) => this.matches(setup, filter)),
        );
        return Promise.all(rows.map((row) => this.getOne(row.id, query)));
    };

    getPage = async () => {
        throw new Error("not used");
    };

    create = async (data: SetupCreate, options: SetupWriteOptions = {}) => {
        const insert = (node: SetupCreate): Setup => {
            // Like Prisma, reject anything that is not a column or relation.
            const allowed = new Set([
                "name",
                "label",
                "cookingDuration",
                "heatingDuration",
                "restDuration",
                "capacity",
                "ownerId",
                "isPublic",
                "isRoot",
                "sourceUrl",
                "tagNames",
                "ingredients",
                "blocks",
                "subSetupIds",
                "newSubSetups",
            ]);
            const unknown = Object.keys(node).filter((k) => !allowed.has(k));
            if (unknown.length)
                throw new Error(`Unknown argument ${unknown.join(", ")}`);
            const {
                tagNames,
                ingredients,
                blocks,
                subSetupIds,
                newSubSetups,
                ...fields
            } = node;
            void tagNames;
            const row = this.seed(fields);
            this.ingredients.set(row.id, ingredients);
            for (const childId of subSetupIds) {
                this.link(row, this.setups.get(childId)!);
            }
            const childIds = newSubSetups.map((child) => {
                const created = insert(child);
                this.link(row, created);
                return created.id;
            });
            this.blocks.set(
                row.id,
                blocks.map((block) =>
                    block.kind === "newSetup"
                        ? {
                              kind: "setup",
                              subSetupId: childIds[block.newSubSetupIndex]!,
                          }
                        : block,
                ),
            );
            return row;
        };
        const root = insert(data);
        this.publish(options.alsoPublish);
        this.assertInvariant();
        return root.id;
    };

    update = async (
        id: string,
        data: SetupUpdate,
        options: SetupWriteOptions = {},
    ) => {
        const { tagNames, ingredients, blocks, subSetupIds, ...fields } = data;
        void tagNames;
        // Like Prisma, `undefined` leaves a column unchanged.
        const defined = Object.fromEntries(
            Object.entries(fields).filter(([, value]) => value !== undefined),
        );
        this.setups.set(id, { ...this.setups.get(id)!, ...defined });
        if (ingredients) this.ingredients.set(id, ingredients);
        if (subSetupIds) this.edges.set(id, new Set(subSetupIds));
        if (blocks) this.blocks.set(id, blocks);
        this.publish(options.alsoPublish);
        this.assertInvariant();
        return id;
    };

    delete = async (id: string) => {
        this.setups.delete(id);
        this.edges.delete(id);
        for (const children of this.edges.values()) children.delete(id);
        return id;
    };

    findDescendants = async (rootIds: string[]) => {
        const seen = new Map<string, Setup>();
        const walk = (id: string) => {
            for (const child of this.children(id)) {
                if (seen.has(child.id)) continue;
                seen.set(child.id, child);
                walk(child.id);
            }
        };
        rootIds.forEach(walk);
        return [...seen.values()];
    };

    private publish(ids: string[] | undefined) {
        for (const id of ids ?? []) {
            this.setups.set(id, { ...this.setups.get(id)!, isPublic: true });
        }
    }
}

/** Only the lookups the setup use cases make: `getAll` by `ids`. */
class FakeIngredientRepository {
    ids = new Set<string>();

    seed(): string {
        const id = randomUUID();
        this.ids.add(id);
        return id;
    }

    async getAll(query: { filters: { ids: string[] }[] }) {
        return query.filters
            .flatMap((filter) => filter.ids)
            .filter((id) => this.ids.has(id))
            .map((id) => ({ id }));
    }
}

const TAGS: Tag[] = [
    { name: "logpose", parentName: null, groupId: null },
    { name: "plat", parentName: "logpose", groupId: null },
    { name: "viande", parentName: "plat", groupId: null },
    { name: "hiver", parentName: "logpose", groupId: null },
    { name: "noel", parentName: null, groupId: null },
];

const noTags = {
    getAll: async () => TAGS,
} as unknown as TagRepository;

const noPhotos: PhotoStorage = {
    put: async () => undefined,
    get: async () => null,
    delete: async () => undefined,
};

/** Blocks showing existing setups. */
const shown = (...ids: string[]) =>
    ids.map((subSetupId) => ({ kind: "setup" as const, subSetupId }));

const dto = (
    label: string,
    {
        subSetupIds = [],
        newSubSetups = [],
        ...overrides
    }: Partial<SetupCreateDTO> & {
        subSetupIds?: string[];
        newSubSetups?: SetupCreateDTO[];
    } = {},
): SetupCreateDTO => ({
    name: `${label.toLowerCase().replace(/\W+/g, "-")}-${randomUUID().slice(0, 8)}`,
    label,
    cookingDuration: 10,
    heatingDuration: 0,
    restDuration: 0,
    capacity: null,
    tagNames: [],
    ingredients: [],
    blocks: [
        ...shown(...subSetupIds),
        ...newSubSetups.map((setup) => ({
            kind: "newSetup" as const,
            setup,
        })),
    ],
    ...overrides,
});

const alice: Viewer = { userId: "alice" };
const bob: Viewer = { userId: "bob" };
const anonymous: Viewer = null;

describe("SetupUseCases", () => {
    let repo: FakeSetupRepository;
    let ingredients: FakeIngredientRepository;
    let useCases: SetupUseCases;

    beforeEach(() => {
        repo = new FakeSetupRepository();
        ingredients = new FakeIngredientRepository();
        useCases = new SetupUseCases(
            repo as unknown as SetupRepository,
            noPhotos,
            ingredients as unknown as IngredientRepository,
            noTags,
        );
    });

    describe("tag filters", () => {
        it("match the tags below the requested ones", async () => {
            const seen: Partial<SetupFilters>[][] = [];
            const getAll = repo.getAll;
            repo.getAll = async (query) => {
                seen.push(query?.filters ?? []);
                return getAll(query);
            };
            await useCases.getAll(null, {
                filters: [
                    { tagsAll: ["logpose", "noel"] },
                    { tagsAny: ["plat", "hiver"] },
                ],
            });
            const [all, any] = seen[0]!;
            expect(all).toEqual({
                tagsEach: [["logpose", "hiver", "plat", "viande"], ["noel"]],
                visibleTo: null,
            });
            expect(any).toEqual({
                tagsEach: [["plat", "viande", "hiver"]],
                visibleTo: null,
            });
        });
    });

    describe("reads", () => {
        it("shows anonymous visitors public setups only", async () => {
            repo.seed({ label: "Public", ownerId: "alice", isPublic: true });
            repo.seed({ label: "Private", ownerId: "alice" });

            const labels = (await useCases.getAll(anonymous)).map(
                (s) => s.label,
            );
            expect(labels).toEqual(["Public"]);
        });

        it("shows a user public setups plus their own private ones", async () => {
            repo.seed({ label: "Public", ownerId: "bob", isPublic: true });
            repo.seed({ label: "Mine", ownerId: "alice" });
            repo.seed({ label: "Bob's", ownerId: "bob" });

            const labels = (await useCases.getAll(alice)).map((s) => s.label);
            expect(labels.sort()).toEqual(["Mine", "Public"]);
        });

        it("keeps the scope when the client sends OR-ed filter branches", async () => {
            const secret = repo.seed({ label: "Secret", ownerId: "bob" });

            const result = await useCases.getAll(alice, {
                filters: [{ name: secret.name }, { visibility: "private" }],
            });
            expect(result).toEqual([]);
        });

        it("browses public and private separately", async () => {
            repo.seed({ label: "Pub", ownerId: "alice", isPublic: true });
            repo.seed({ label: "Priv", ownerId: "alice" });
            repo.seed({ label: "Other priv", ownerId: "bob" });

            const pub = await useCases.getAll(alice, {
                filters: [{ visibility: "public" }],
            });
            const priv = await useCases.getAll(alice, {
                filters: [{ visibility: "private" }],
            });
            expect(pub.map((s) => s.label)).toEqual(["Pub"]);
            expect(priv.map((s) => s.label)).toEqual(["Priv"]);
        });

        it("hides someone else's private setup as not found", async () => {
            const secret = repo.seed({ label: "Secret", ownerId: "bob" });
            expect(await useCases.getOne(alice, secret.id)).toBeNull();
            expect(await useCases.getOne(anonymous, secret.id)).toBeNull();
            expect(await useCases.getOne(bob, secret.id)).not.toBeNull();
        });

        it("filters unreadable parents out of a public setup", async () => {
            const sauce = repo.seed({
                label: "Sauce",
                ownerId: "alice",
                isPublic: true,
            });
            const secretPizza = repo.seed({ label: "Pizza", ownerId: "bob" });
            repo.link(secretPizza, sauce);

            const asAnon = await useCases.getOne(anonymous, sauce.id, {
                include: ["parentSetups"],
            });
            const asBob = await useCases.getOne(bob, sauce.id, {
                include: ["parentSetups"],
            });
            expect(asAnon?.parentSetups).toEqual([]);
            expect(asBob?.parentSetups.map((s) => s.label)).toEqual(["Pizza"]);
        });
    });

    describe("descendants", () => {
        it("lists every readable sub-setup once, at any depth", async () => {
            const plat = repo.seed({ label: "Plat", ownerId: "alice" });
            const a = repo.seed({ label: "A", ownerId: "alice" });
            const b = repo.seed({ label: "B", ownerId: "alice" });
            const fond = repo.seed({ label: "Fond", ownerId: "alice" });
            const secret = repo.seed({ label: "Secret", ownerId: "bob" });
            repo.link(plat, a);
            repo.link(plat, b);
            repo.link(a, fond);
            repo.link(b, fond);
            repo.link(b, secret);

            const labels = (await useCases.getDescendants(alice, plat.id))
                ?.map((setup) => setup.label)
                .sort();
            expect(labels).toEqual(["A", "B", "Fond"]);
        });

        it("is not found for an unreadable setup", async () => {
            const secret = repo.seed({ label: "Secret", ownerId: "bob" });
            expect(await useCases.getDescendants(alice, secret.id)).toBeNull();
        });
    });

    describe("create", () => {
        it("stores ingredients with their quantities, nested ones too", async () => {
            const flour = ingredients.seed();
            const tomato = ingredients.seed();
            const id = await useCases.create(alice, {
                ...dto("Pizza", {
                    ingredients: [
                        { ingredientId: tomato, quantity: 3, unit: "piece" },
                    ],
                    newSubSetups: [
                        dto("Dough", {
                            ingredients: [
                                {
                                    ingredientId: flour,
                                    quantity: 500,
                                    unit: "g",
                                },
                            ],
                        }),
                    ],
                }),
                publishDescendants: false,
            });
            expect(repo.ingredients.get(id)).toEqual([
                { ingredientId: tomato, quantity: 3, unit: "piece" },
            ]);
            const dough = [...repo.setups.values()].find(
                (s) => s.label === "Dough",
            )!;
            expect(repo.ingredients.get(dough.id)).toEqual([
                { ingredientId: flour, quantity: 500, unit: "g" },
            ]);
        });

        it("writes blocks in order, pointing at new sub-setups once created", async () => {
            const sauce = repo.seed({ label: "Sauce", ownerId: "alice" });
            const id = await useCases.create(alice, {
                ...dto("Pizza", {
                    blocks: [
                        { kind: "newSetup", setup: dto("Dough") },
                        { kind: "setup", subSetupId: sauce.id },
                        { kind: "text", title: "Method", body: "Bake." },
                    ],
                }),
                publishDescendants: false,
            });
            const dough = [...(repo.edges.get(id) ?? [])].find(
                (childId) => childId !== sauce.id,
            );
            expect(dough).toBeDefined();
            expect(repo.blocks.get(id)).toEqual([
                { kind: "setup", subSetupId: dough },
                { kind: "setup", subSetupId: sauce.id },
                { kind: "text", title: "Method", body: "Bake." },
            ]);
        });

        it("rejects unknown ingredients, nested ones too", async () => {
            const unknown = randomUUID();
            await expect(
                useCases.create(alice, {
                    ...dto("Pizza", {
                        newSubSetups: [
                            dto("Dough", {
                                ingredients: [
                                    {
                                        ingredientId: unknown,
                                        quantity: 1,
                                        unit: "g",
                                    },
                                ],
                            }),
                        ],
                    }),
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(IngredientNotFoundError);
            expect(repo.setups.size).toBe(0);
        });

        it("requires sign-in", async () => {
            await expect(
                useCases.create(anonymous, {
                    ...dto("X"),
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(AuthenticationRequiredError);
        });

        it("defaults to private and stamps the owner on the whole tree", async () => {
            const id = await useCases.create(alice, {
                ...dto("Pizza", { newSubSetups: [dto("Dough")] }),
                publishDescendants: false,
            });
            for (const setup of repo.setups.values()) {
                expect(setup.ownerId).toBe("alice");
                expect(setup.isPublic).toBe(false);
            }
            expect(repo.setups.get(id)?.label).toBe("Pizza");
        });

        it("makes a top-level setup a dish and its new sub-setups components", async () => {
            const id = await useCases.create(alice, {
                ...dto("Pizza", {
                    newSubSetups: [
                        dto("Dough"),
                        dto("Pesto", { isRoot: true }),
                    ],
                }),
                publishDescendants: false,
            });
            const byLabel = (label: string) =>
                [...repo.setups.values()].find((s) => s.label === label);
            expect(repo.setups.get(id)?.isRoot).toBe(true);
            expect(byLabel("Dough")?.isRoot).toBe(false);
            expect(byLabel("Pesto")?.isRoot).toBe(true);
        });

        it("makes new sub-setups of a public setup public", async () => {
            await useCases.create(alice, {
                ...dto("Pizza", {
                    isPublic: true,
                    newSubSetups: [
                        dto("Dough", { newSubSetups: [dto("Yeast")] }),
                    ],
                }),
                publishDescendants: false,
            });
            expect([...repo.setups.values()].every((s) => s.isPublic)).toBe(
                true,
            );
        });

        it("rejects a private new sub-setup under a public one", async () => {
            await expect(
                useCases.create(alice, {
                    ...dto("Pizza", {
                        isPublic: true,
                        newSubSetups: [dto("Dough", { isPublic: false })],
                    }),
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(InvalidSubSetupVisibilityError);
        });

        it("can link public setups and the viewer's own private ones", async () => {
            const pub = repo.seed({
                label: "Pub",
                ownerId: "bob",
                isPublic: true,
            });
            const mine = repo.seed({ label: "Mine", ownerId: "alice" });
            await useCases.create(alice, {
                ...dto("Pizza", { subSetupIds: [pub.id, mine.id] }),
                publishDescendants: false,
            });
        });

        it("cannot link someone else's private setup", async () => {
            const secret = repo.seed({ label: "Secret", ownerId: "bob" });
            await expect(
                useCases.create(alice, {
                    ...dto("Pizza", { subSetupIds: [secret.id] }),
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(SetupNotFoundError);
        });

        it("refuses a public setup over private sub-setups, naming them", async () => {
            const dough = repo.seed({ label: "Dough", ownerId: "alice" });
            const yeast = repo.seed({ label: "Yeast", ownerId: "alice" });
            repo.link(dough, yeast);

            const error = await useCases
                .create(alice, {
                    ...dto("Pizza", {
                        isPublic: true,
                        subSetupIds: [dough.id],
                    }),
                    publishDescendants: false,
                })
                .catch((e: unknown) => e);
            expect(error).toBeInstanceOf(SetupHasPrivateDescendantsError);
            const { details } = error as SetupHasPrivateDescendantsError;
            expect(details.canPublishAll).toBe(true);
            expect(
                details.ownPrivateDescendants.map((s) => s.label).sort(),
            ).toEqual(["Dough", "Yeast"]);
            expect(repo.setups.size).toBe(2); // nothing written
        });

        it("publishes the private sub-tree when asked", async () => {
            const dough = repo.seed({ label: "Dough", ownerId: "alice" });
            const yeast = repo.seed({ label: "Yeast", ownerId: "alice" });
            repo.link(dough, yeast);

            await useCases.create(alice, {
                ...dto("Pizza", { isPublic: true, subSetupIds: [dough.id] }),
                publishDescendants: true,
            });
            expect(repo.setups.get(dough.id)?.isPublic).toBe(true);
            expect(repo.setups.get(yeast.id)?.isPublic).toBe(true);
        });
    });

    describe("update", () => {
        const children = (setup: Setup) =>
            [...(repo.edges.get(setup.id) ?? [])].sort();

        it("replaces ingredients, and leaves them alone when omitted", async () => {
            const flour = ingredients.seed();
            const salt = ingredients.seed();
            const dough = repo.seed({ label: "Dough", ownerId: "alice" });
            const item = (ingredientId: string) => ({
                ingredientId,
                quantity: 1,
                unit: "g" as const,
            });

            await useCases.update(alice, dough.id, {
                ingredients: [item(flour)],
                publishDescendants: false,
            });
            await useCases.update(alice, dough.id, {
                label: "Bread dough",
                publishDescendants: false,
            });
            expect(repo.ingredients.get(dough.id)).toEqual([item(flour)]);
            expect(repo.setups.get(dough.id)?.label).toBe("Bread dough");

            await useCases.update(alice, dough.id, {
                ingredients: [item(salt)],
                publishDescendants: false,
            });
            expect(repo.ingredients.get(dough.id)).toEqual([item(salt)]);

            await expect(
                useCases.update(alice, dough.id, {
                    ingredients: [item(randomUUID())],
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(IngredientNotFoundError);
        });

        it("stores both durations, and updates each on its own", async () => {
            const id = await useCases.create(alice, {
                ...dto("Roast", { cookingDuration: 20, heatingDuration: 90 }),
                publishDescendants: false,
            });
            await useCases.update(alice, id, {
                heatingDuration: 75,
                publishDescendants: false,
            });
            expect(repo.setups.get(id)).toMatchObject({
                cookingDuration: 20,
                heatingDuration: 75,
            });
        });

        it("updates whether a setup is a dish, and leaves it alone when omitted", async () => {
            const id = await useCases.create(alice, {
                ...dto("Pesto", { isRoot: false }),
                publishDescendants: false,
            });
            expect(repo.setups.get(id)?.isRoot).toBe(false);
            await useCases.update(alice, id, {
                isRoot: true,
                publishDescendants: false,
            });
            expect(repo.setups.get(id)?.isRoot).toBe(true);
            await useCases.update(alice, id, {
                label: "Basil pesto",
                publishDescendants: false,
            });
            expect(repo.setups.get(id)?.isRoot).toBe(true);
        });

        it("stores where a setup comes from, keeps it when omitted, clears it with null", async () => {
            const url = "https://julescooking.com/?recipes=ras-el-hanout-oil";
            const id = await useCases.create(alice, {
                ...dto("Ras el hanout oil", { sourceUrl: url }),
                publishDescendants: false,
            });
            expect(repo.setups.get(id)?.sourceUrl).toBe(url);
            await useCases.update(alice, id, {
                label: "Spiced oil",
                publishDescendants: false,
            });
            expect(repo.setups.get(id)?.sourceUrl).toBe(url);
            await useCases.update(alice, id, {
                sourceUrl: null,
                publishDescendants: false,
            });
            expect(repo.setups.get(id)?.sourceUrl).toBeNull();
        });

        it("has no source unless given one", async () => {
            const id = await useCases.create(alice, {
                ...dto("Pesto"),
                publishDescendants: false,
            });
            expect(repo.setups.get(id)?.sourceUrl).toBeNull();
        });

        it("replaces linked sub-setups", async () => {
            const pizza = repo.seed({ label: "Pizza", ownerId: "alice" });
            const dough = repo.seed({ label: "Dough", ownerId: "alice" });
            const sauce = repo.seed({ label: "Sauce", ownerId: "alice" });
            repo.link(pizza, dough);

            await useCases.update(alice, pizza.id, {
                blocks: shown(sauce.id),
                publishDescendants: false,
            });
            expect(children(pizza)).toEqual([sauce.id]);
        });

        it("refuses links that would make a cycle", async () => {
            const pizza = repo.seed({ label: "Pizza", ownerId: "alice" });
            const dough = repo.seed({ label: "Dough", ownerId: "alice" });
            const yeast = repo.seed({ label: "Yeast", ownerId: "alice" });
            repo.link(pizza, dough);
            repo.link(dough, yeast);

            for (const target of [yeast, pizza]) {
                await expect(
                    useCases.update(alice, target.id, {
                        blocks: shown(pizza.id),
                        publishDescendants: false,
                    }),
                ).rejects.toBeInstanceOf(SetupCycleError);
            }
        });

        it("keeps links to setups the editor cannot see", async () => {
            const pizza = repo.seed({ label: "Pizza", ownerId: "alice" });
            const bobs = repo.seed({ label: "Bob's", ownerId: "bob" });
            const sauce = repo.seed({ label: "Sauce", ownerId: "alice" });
            repo.link(pizza, bobs);

            await useCases.update(alice, pizza.id, {
                blocks: shown(sauce.id),
                publishDescendants: false,
            });
            expect(children(pizza)).toEqual([bobs.id, sauce.id].sort());
            expect(repo.blocks.get(pizza.id)).toEqual(shown(sauce.id, bobs.id));
        });

        it("a public setup can only link public setups", async () => {
            const pizza = repo.seed({
                label: "Pizza",
                ownerId: "alice",
                isPublic: true,
            });
            const sauce = repo.seed({ label: "Sauce", ownerId: "alice" });

            await expect(
                useCases.update(alice, pizza.id, {
                    blocks: shown(sauce.id),
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(SetupHasPrivateDescendantsError);

            await useCases.update(alice, pizza.id, {
                blocks: shown(sauce.id),
                publishDescendants: true,
            });
            expect(repo.setups.get(sauce.id)?.isPublic).toBe(true);
        });

        it("is owner-only", async () => {
            const pub = repo.seed({
                label: "Pub",
                ownerId: "bob",
                isPublic: true,
            });
            const secret = repo.seed({ label: "Secret", ownerId: "bob" });

            await expect(
                useCases.update(alice, pub.id, {
                    label: "Hacked",
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(ForbiddenError);
            await expect(
                useCases.update(alice, secret.id, {
                    label: "Hacked",
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(SetupNotFoundError);
        });

        it("publishing needs every descendant public", async () => {
            const pizza = repo.seed({ label: "Pizza", ownerId: "alice" });
            const dough = repo.seed({ label: "Dough", ownerId: "alice" });
            const yeast = repo.seed({ label: "Yeast", ownerId: "alice" });
            repo.link(pizza, dough);
            repo.link(dough, yeast);

            await expect(
                useCases.update(alice, pizza.id, {
                    isPublic: true,
                    publishDescendants: false,
                }),
            ).rejects.toBeInstanceOf(SetupHasPrivateDescendantsError);

            await useCases.update(alice, pizza.id, {
                isPublic: true,
                publishDescendants: true,
            });
            expect(
                [pizza, dough, yeast].map(
                    (s) => repo.setups.get(s.id)?.isPublic,
                ),
            ).toEqual([true, true, true]);
        });

        it("never publishes someone else's private setup", async () => {
            const pizza = repo.seed({ label: "Pizza", ownerId: "alice" });
            const bobs = repo.seed({ label: "Bob's", ownerId: "bob" });
            repo.link(pizza, bobs); // bob made it private after it was linked

            const error = await useCases
                .update(alice, pizza.id, {
                    isPublic: true,
                    publishDescendants: true,
                })
                .catch((e: unknown) => e);
            expect(error).toBeInstanceOf(SetupHasPrivateDescendantsError);
            const { details } = error as SetupHasPrivateDescendantsError;
            expect(details).toEqual({
                ownPrivateDescendants: [],
                foreignPrivateCount: 1,
                canPublishAll: false,
            });
            expect(repo.setups.get(bobs.id)?.isPublic).toBe(false);
        });

        it("cannot make private a setup used by a public one", async () => {
            const pizza = repo.seed({
                label: "Pizza",
                ownerId: "bob",
                isPublic: true,
            });
            const sauce = repo.seed({
                label: "Sauce",
                ownerId: "alice",
                isPublic: true,
            });
            repo.link(pizza, sauce);

            const error = await useCases
                .update(alice, sauce.id, {
                    isPublic: false,
                    publishDescendants: false,
                })
                .catch((e: unknown) => e);
            expect(error).toBeInstanceOf(SetupUsedByPublicSetupsError);
            expect(
                (error as SetupUsedByPublicSetupsError).details.publicParents,
            ).toEqual([{ id: pizza.id, label: "Pizza" }]);
        });

        it("can make private a setup used only by private ones", async () => {
            const pizza = repo.seed({ label: "Pizza", ownerId: "alice" });
            const sauce = repo.seed({
                label: "Sauce",
                ownerId: "alice",
                isPublic: true,
            });
            repo.link(pizza, sauce);
            await useCases.update(alice, sauce.id, {
                isPublic: false,
                publishDescendants: false,
            });
            expect(repo.setups.get(sauce.id)?.isPublic).toBe(false);
        });
    });

    describe("delete", () => {
        it("is owner-only", async () => {
            const pub = repo.seed({
                label: "Pub",
                ownerId: "bob",
                isPublic: true,
            });
            await expect(useCases.delete(alice, pub.id)).rejects.toBeInstanceOf(
                ForbiddenError,
            );
            await expect(useCases.delete(bob, pub.id)).resolves.toBe(pub.id);
        });
    });
});
