/* eslint-disable @typescript-eslint/require-await -- in-memory fake of an async port */
import type { Viewer } from "@/domain/auth/viewer";
import { CreateTagUseCase } from "@/domain/use-cases/mutate/create-tag.use-case";
import { DeleteTagUseCase } from "@/domain/use-cases/mutate/delete-tag.use-case";
import { UpdateTagGroupUseCase } from "@/domain/use-cases/mutate/update-tag-group.use-case";
import { UpdateTagUseCase } from "@/domain/use-cases/mutate/update-tag.use-case";
import { FetchTagUsageUseCase } from "@/domain/use-cases/query/fetch-tag-usage.use-case";
import { FetchTagsUseCase } from "@/domain/use-cases/query/fetch-tags.use-case";
import { AuthenticationRequiredError } from "@/utils/errors";
import type {
    Tag,
    TagGroup,
    TagGroupUpdate,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { beforeEach, describe, expect, it } from "vitest";
import {
    TagAlreadyExistsError,
    TagCycleError,
    TagGroupAlreadyExistsError,
    TagNotFoundError,
} from "./tag.error";
import type { TagRepository, TagWrite } from "./tag.repository";

class FakeTagRepository {
    tags = new Map<string, Tag>();
    groups = new Map<string, TagGroup>();
    used: string[] = [];
    writes: { name: string; data: TagWrite }[] = [];

    seed(name: string, parentName: string | null = null) {
        this.tags.set(name, { name, parentName, groupId: null });
    }

    seedGroup(id: string, name: string, parentName: string | null) {
        this.groups.set(id, { id, name, parentName, position: 0 });
    }

    getAll = async () => [...this.tags.values()];
    getGroups = async () => [...this.groups.values()];
    getUsed = async () => this.used.map((name) => this.tags.get(name)!);

    getAllWithUsage = async () =>
        [...this.tags.values()].map((tag) => ({
            ...tag,
            setupCount: 0,
            ingredientCount: 0,
        }));

    findByName = async (name: string) => this.tags.get(name) ?? null;
    findGroup = async (id: string) => this.groups.get(id) ?? null;

    create = async ({ name, parentName }: TagWrite & { name: string }) => {
        const tag = { name, parentName: parentName ?? null, groupId: null };
        this.tags.set(name, tag);
        return tag;
    };

    update = async (name: string, data: TagWrite) => {
        this.writes.push({ name, data });
        const tag = { ...this.tags.get(name)! };
        if (data.parentName !== undefined) tag.parentName = data.parentName;
        if (data.name !== undefined) tag.name = data.name;
        this.tags.delete(name);
        this.tags.set(tag.name, tag);
        return tag;
    };

    delete = async (name: string) => {
        this.tags.delete(name);
    };

    updateGroup = async (id: string, data: TagGroupUpdate) => {
        const group = { ...this.groups.get(id)!, ...data };
        this.groups.set(id, group);
        return group;
    };
}

const alice: Viewer = { userId: "alice" };

describe("tag management", () => {
    let repo: FakeTagRepository;
    let create: CreateTagUseCase;
    let update: UpdateTagUseCase;
    let remove: DeleteTagUseCase;
    let usage: FetchTagUsageUseCase;
    let fetch: FetchTagsUseCase;
    let updateGroup: UpdateTagGroupUseCase;

    beforeEach(() => {
        repo = new FakeTagRepository();
        const port = repo as unknown as TagRepository;
        create = new CreateTagUseCase(port);
        update = new UpdateTagUseCase(port);
        remove = new DeleteTagUseCase(port);
        usage = new FetchTagUsageUseCase(port);
        fetch = new FetchTagsUseCase(port);
        updateGroup = new UpdateTagGroupUseCase(port);
    });

    it("needs a signed-in user", async () => {
        repo.seed("vegan");
        for (const call of [
            () => usage.execute({ viewer: null }),
            () => update.execute({ viewer: null, name: "vegan", data: {} }),
            () => remove.execute({ viewer: null, name: "vegan" }),
            () => updateGroup.execute({ viewer: null, id: "group", data: {} }),
        ]) {
            await expect(call()).rejects.toBeInstanceOf(
                AuthenticationRequiredError,
            );
        }
    });

    it("renames", async () => {
        repo.seed("veggie");
        const tag = await update.execute({
            viewer: alice,
            name: "veggie",
            data: { name: "vegetarian" },
        });
        expect(tag.name).toBe("vegetarian");
        expect(repo.tags.has("veggie")).toBe(false);
    });

    it("refuses a rename onto an existing tag", async () => {
        repo.seed("veggie");
        repo.seed("vegetarian");
        await expect(
            update.execute({
                viewer: alice,
                name: "veggie",
                data: { name: "vegetarian" },
            }),
        ).rejects.toBeInstanceOf(TagAlreadyExistsError);
    });

    it("moving a tag takes it out of its group unless one is named", async () => {
        repo.seed("logpose");
        repo.seed("plat");
        await update.execute({
            viewer: alice,
            name: "plat",
            data: { parentName: "logpose" },
        });
        expect(repo.writes.at(-1)?.data).toEqual({
            name: undefined,
            parentName: "logpose",
            groupName: null,
        });
        await update.execute({
            viewer: alice,
            name: "plat",
            data: { parentName: "logpose", groupName: "Service" },
        });
        expect(repo.writes.at(-1)?.data).toEqual({
            name: undefined,
            parentName: undefined,
            groupName: "Service",
        });
    });

    it("refuses to put a tag below itself", async () => {
        repo.seed("logpose");
        repo.seed("plat", "logpose");
        repo.seed("viande", "plat");
        for (const parentName of ["viande", "logpose"]) {
            await expect(
                update.execute({
                    viewer: alice,
                    name: "logpose",
                    data: { parentName },
                }),
            ).rejects.toBeInstanceOf(TagCycleError);
        }
    });

    it("refuses an unknown parent", async () => {
        repo.seed("plat");
        await expect(
            update.execute({
                viewer: alice,
                name: "plat",
                data: { parentName: "nope" },
            }),
        ).rejects.toBeInstanceOf(TagNotFoundError);
        await expect(
            create.execute({
                viewer: alice,
                tag: { name: "dessert", parentName: "nope", groupName: null },
            }),
        ).rejects.toBeInstanceOf(TagNotFoundError);
    });

    it("lists used tags with their ancestors", async () => {
        repo.seed("logpose");
        repo.seed("plat", "logpose");
        repo.seed("viande", "plat");
        repo.seed("hiver", "logpose");
        repo.used = ["viande"];
        const { tags } = await fetch.execute({ viewer: null, scope: "used" });
        expect(tags.map((tag) => tag.name).sort()).toEqual([
            "logpose",
            "plat",
            "viande",
        ]);
    });

    it("refuses a group name taken under the same parent", async () => {
        repo.seed("logpose");
        repo.seedGroup("a", "Service", "logpose");
        repo.seedGroup("b", "Saison", "logpose");
        repo.seedGroup("c", "Saison", null);
        await expect(
            updateGroup.execute({
                viewer: alice,
                id: "a",
                data: { name: "Saison" },
            }),
        ).rejects.toBeInstanceOf(TagGroupAlreadyExistsError);
        const group = await updateGroup.execute({
            viewer: alice,
            id: "c",
            data: { name: "Service" },
        });
        expect(group.name).toBe("Service");
    });

    it("reports unknown tags", async () => {
        await expect(
            update.execute({ viewer: alice, name: "nope", data: {} }),
        ).rejects.toBeInstanceOf(TagNotFoundError);
        await expect(
            remove.execute({ viewer: alice, name: "nope" }),
        ).rejects.toBeInstanceOf(TagNotFoundError);
    });

    it("deletes", async () => {
        repo.seed("vegan");
        await remove.execute({ viewer: alice, name: "vegan" });
        expect(repo.tags.size).toBe(0);
    });
});
