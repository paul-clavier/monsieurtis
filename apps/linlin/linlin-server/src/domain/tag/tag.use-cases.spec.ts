/* eslint-disable @typescript-eslint/require-await -- in-memory fake of an async port */
import type { Viewer } from "@/domain/auth/viewer";
import { DeleteTagUseCase } from "@/domain/use-cases/mutate/delete-tag.use-case";
import { UpdateTagUseCase } from "@/domain/use-cases/mutate/update-tag.use-case";
import { FetchTagUsageUseCase } from "@/domain/use-cases/query/fetch-tag-usage.use-case";
import { AuthenticationRequiredError } from "@/utils/errors";
import type {
    Tag,
    TagUpdate,
} from "@monsieurtis/linlin-interfaces/domain/tag.entity";
import { beforeEach, describe, expect, it } from "vitest";
import { TagAlreadyExistsError, TagNotFoundError } from "./tag.error";
import type { TagRepository } from "./tag.repository";

class FakeTagRepository {
    tags = new Map<string, Tag>();

    seed(name: string, categoryName: string | null = null) {
        this.tags.set(name, { name, categoryName });
    }

    getAllWithUsage = async () =>
        [...this.tags.values()].map((tag) => ({
            ...tag,
            setupCount: 0,
            ingredientCount: 0,
        }));

    findByName = async (name: string) => this.tags.get(name) ?? null;

    update = async (name: string, data: TagUpdate) => {
        const tag = { ...this.tags.get(name)! };
        if (data.categoryName !== undefined) {
            tag.categoryName = data.categoryName;
        }
        if (data.name !== undefined) tag.name = data.name;
        this.tags.delete(name);
        this.tags.set(tag.name, tag);
        return tag;
    };

    delete = async (name: string) => {
        this.tags.delete(name);
    };
}

const alice: Viewer = { userId: "alice" };

describe("tag management", () => {
    let repo: FakeTagRepository;
    let update: UpdateTagUseCase;
    let remove: DeleteTagUseCase;
    let usage: FetchTagUsageUseCase;

    beforeEach(() => {
        repo = new FakeTagRepository();
        const port = repo as unknown as TagRepository;
        update = new UpdateTagUseCase(port);
        remove = new DeleteTagUseCase(port);
        usage = new FetchTagUsageUseCase(port);
    });

    it("needs a signed-in user", async () => {
        repo.seed("vegan");
        for (const call of [
            () => usage.execute({ viewer: null }),
            () => update.execute({ viewer: null, name: "vegan", data: {} }),
            () => remove.execute({ viewer: null, name: "vegan" }),
        ]) {
            await expect(call()).rejects.toBeInstanceOf(
                AuthenticationRequiredError,
            );
        }
    });

    it("renames and recategorizes", async () => {
        repo.seed("veggie");
        const tag = await update.execute({
            viewer: alice,
            name: "veggie",
            data: { name: "vegetarian", categoryName: "Diet" },
        });
        expect(tag).toEqual({ name: "vegetarian", categoryName: "Diet" });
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

    it("keeping the same name only changes the category", async () => {
        repo.seed("vegan");
        const tag = await update.execute({
            viewer: alice,
            name: "vegan",
            data: { name: "vegan", categoryName: null },
        });
        expect(tag).toEqual({ name: "vegan", categoryName: null });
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
