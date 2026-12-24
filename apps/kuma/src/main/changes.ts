/** What a session's folder holds for the window: its branch and its changes. */
import type { ChangedFile, Workspace } from "#shared/types";
import { lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Runs git in a folder, and returns what it printed. */
export type Git = (folder: string, args: string[]) => Promise<string>;

/** What a commit is compared with when there is none before. */
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const BASES = ["origin/HEAD", "origin/main", "origin/master", "main", "master"];
/** Neither a repository's settings nor its files may have git run something. */
const PLAIN = ["--no-ext-diff", "--no-textconv", "--no-renames"];
const MAX_READ = 1024 * 1024;
const MAX_UNTRACKED = 2000;
const MAX_DIFF = 200_000;

const quiet = (promise: Promise<string>) =>
    promise.then((out) => out.trim()).catch(() => null);

/** A file git doesn't know yet. `null`: too large, or not text. */
const readNew = (root: string, path: string): string | null => {
    try {
        const file = join(root, path);
        // A link is never followed: it may lead out of the folder.
        const stats = lstatSync(file);
        if (!stats.isFile() || stats.size > MAX_READ) return null;
        const content = readFileSync(file);
        return content.includes(0) ? null : content.toString();
    } catch {
        return null;
    }
};

const linesOf = (text: string): string[] =>
    text === "" ? [] : text.replace(/\n$/, "").split("\n");

const rootOf = (git: Git, folder: string) =>
    quiet(git(folder, ["rev-parse", "--show-toplevel"]));

/** Where the branch left the main one, or else the last commit. */
const baseOf = async (git: Git, root: string): Promise<string> => {
    for (const name of BASES) {
        const base = await quiet(git(root, ["merge-base", "HEAD", name]));
        if (base) return base;
    }
    return (
        (await quiet(git(root, ["rev-parse", "--verify", "HEAD"]))) ??
        EMPTY_TREE
    );
};

const newFiles = async (git: Git, root: string): Promise<string[]> =>
    (await git(root, ["ls-files", "--others", "--exclude-standard", "-z"]))
        .split("\0")
        .filter(Boolean);

export const readWorkspace = async (
    git: Git,
    folder: string,
): Promise<Pick<Workspace, "branch" | "files">> => {
    const root = await rootOf(git, folder);
    if (!root) return { branch: null, files: null };
    const base = await baseOf(git, root);
    const [branch, numbers, added] = await Promise.all([
        quiet(git(root, ["branch", "--show-current"])),
        git(root, ["diff", "--numstat", "-z", ...PLAIN, base, "--"]),
        newFiles(git, root),
    ]);
    const known = numbers
        .split("\0")
        .filter(Boolean)
        .map((line): ChangedFile => {
            const [plus, minus, ...path] = line.split("\t");
            return {
                path: path.join("\t"),
                // "-" for what isn't text.
                added: Number(plus) || 0,
                removed: Number(minus) || 0,
            };
        });
    const fresh = added.map(
        (path, i): ChangedFile => ({
            path,
            added:
                i < MAX_UNTRACKED
                    ? linesOf(readNew(root, path) ?? "").length
                    : 0,
            removed: 0,
        }),
    );
    return {
        branch: branch || "Detached",
        files: [...known, ...fresh].sort((a, b) =>
            a.path.localeCompare(b.path),
        ),
    };
};

/** One file's changes, as git shows them. */
export const readDiff = async (
    git: Git,
    folder: string,
    path: string,
): Promise<string> => {
    const root = await rootOf(git, folder);
    if (!root) throw new Error("This folder isn't a git repository");
    let diff: string;
    if ((await newFiles(git, root)).includes(path)) {
        const text = readNew(root, path);
        diff =
            text === null
                ? "This file can't be shown."
                : linesOf(text)
                      .map((line) => `+${line}`)
                      .join("\n");
    } else {
        const base = await baseOf(git, root);
        const file = `:(top,literal)${path}`;
        const out = await git(root, ["diff", ...PLAIN, base, "--", file]);
        // Its first lines only name the file.
        const start = out.indexOf("\n@@");
        diff = start < 0 ? out : out.slice(start + 1);
    }
    return diff.length > MAX_DIFF
        ? `${diff.slice(0, MAX_DIFF)}\n[cut: too long to show]`
        : diff;
};
