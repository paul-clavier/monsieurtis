import type { Skill } from "#shared/types";
import {
    cpSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    renameSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";

const SKILL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

const field = (header: string, name: string): string => {
    const match = new RegExp(`^${name}:[ \\t]*(.*(?:\\n[ \\t]+.*)*)`, "m").exec(
        header,
    );
    const value = (match?.[1] ?? "")
        .replace(/^[>|][+-]?\s*/, "")
        .replace(/\s*\n\s*/g, " ")
        .trim();
    if (/^".*"$/.test(value)) {
        try {
            return JSON.parse(value) as string;
        } catch {
            return value.slice(1, -1);
        }
    }
    return value.replace(/^'(.*)'$/, "$1").replaceAll("''", "'");
};

/** `tags: [a, b]`, `tags: a, b`, or one a line. */
const tagsOf = (header: string): string[] =>
    cleanTags(
        field(header, "tags")
            .replace(/^\[|\]$/g, "")
            .replace(/(^|\s)-\s+/g, ",")
            .split(",")
            .map((tag) => tag.trim().replace(/^(["'])(.*)\1$/, "$2")),
    );

const cleanTags = (tags: string[]): string[] => [
    ...new Set(
        tags
            .map((tag) =>
                tag
                    .toLowerCase()
                    .replace(/[[\],"'\n]/g, " ")
                    .trim(),
            )
            .filter(Boolean),
    ),
];

export const parseSkill = (name: string, file: string): Skill => {
    const header = FRONTMATTER.exec(file);
    const tags = header ? tagsOf(header[1]!) : [];
    return {
        name,
        description: header ? field(header[1]!, "description") : "",
        ...(tags.length > 0 ? { tags } : {}),
        content: header ? file.slice(header[0].length).trimStart() : file,
    };
};

export const formatSkill = (skill: Skill): string =>
    `---\nname: ${skill.name}\ndescription: ${JSON.stringify(skill.description)}\n${skill.tags?.length ? `tags: [${cleanTags(skill.tags).join(", ")}]\n` : ""}---\n\n${skill.content.trim()}\n`;

/** Skills are folders with a SKILL.md, the format Claude Code and Pi share. */
export class Skills {
    constructor(private readonly root: string) {}

    list(): Skill[] {
        return readdirSync(this.root)
            .sort()
            .filter((name) => existsSync(join(this.root, name, "SKILL.md")))
            .map((name) => this.read(name));
    }

    read(name: string): Skill {
        return parseSkill(
            name,
            readFileSync(join(this.path(name), "SKILL.md"), "utf8"),
        );
    }

    /** The files that come with a skill, as paths from its folder. */
    files(name: string): string[] {
        return readdirSync(this.path(name), {
            recursive: true,
            withFileTypes: true,
        })
            .filter((entry) => entry.isFile() && entry.name !== "SKILL.md")
            .map((entry) => join(entry.parentPath, entry.name))
            .slice(0, 100);
    }

    path(name: string): string {
        if (!SKILL_NAME.test(name))
            throw new Error("Use lowercase letters, digits and dashes");
        return join(this.root, name);
    }

    save(skill: Skill, previousName: string | null) {
        const folder = this.path(skill.name);
        if (previousName !== skill.name && existsSync(folder))
            throw new Error("A skill with this name already exists");
        if (previousName && previousName !== skill.name)
            renameSync(this.path(previousName), folder);
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, "SKILL.md"), formatSkill(skill));
    }

    /** Has these skills and no other. */
    mirror(skills: Skill[]) {
        for (const { name } of this.list())
            if (!skills.some((s) => s.name === name))
                rmSync(this.path(name), { recursive: true, force: true });
        for (const skill of skills) this.save(skill, skill.name);
    }

    /** Copies a skill folder, or every skill of a folder of skills. */
    import(source: string): string[] {
        const folders = existsSync(join(source, "SKILL.md"))
            ? [source]
            : readdirSync(source)
                  .map((name) => join(source, name))
                  .filter((path) => existsSync(join(path, "SKILL.md")));
        if (folders.length === 0) throw new Error("No SKILL.md in this folder");
        return folders
            .map((path) => {
                const name = basename(path)
                    .toLowerCase()
                    .replace(/[^a-z0-9-]+/g, "-");
                if (!SKILL_NAME.test(name) || existsSync(this.path(name)))
                    return null;
                cpSync(path, this.path(name), {
                    recursive: true,
                    dereference: true,
                });
                return name;
            })
            .filter((name): name is string => name !== null);
    }
}
