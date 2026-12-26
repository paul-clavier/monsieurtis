import { expect, it } from "vitest";
import type { GitSetting } from "./repositories";
import { checkGh, checkGit, unsafeSetting } from "./repositories";

const repositories = { "me/app": "write", "me/docs": "read" } as const;
const remote = (name: string, url: string): GitSetting => [
    `remote.${name}.url`,
    url,
];
const app = [remote("origin", "git@github.com:me/app.git")];
const docs = [remote("origin", "https://github.com/me/docs")];
const other = [remote("origin", "https://github.com/me/other")];
/** Words between quotes stay together. */
const split = (command: string) =>
    (command.match(/"[^"]*"|\S+/g) ?? []).map((w) => w.replaceAll('"', ""));

const git = (command: string, settings: GitSetting[] = app) =>
    checkGit(repositories, split(command), settings);
const gh = (
    command: string,
    access: "read" | "write" = "read",
    settings: GitSetting[] = app,
) => checkGh(repositories, split(command), access, settings);

it("lets git reach what is listed", () => {
    git("push -u origin main");
    git("push");
    git("pull --rebase origin main", docs);
    git("clone --depth 1 https://github.com/me/docs.git folder");
    git("fetch origin", [...app, remote("fork", "https://github.com/x/y")]);
    git("commit -m x", other);
});

it.each([
    ["push origin main", docs, "only reads"],
    ["push", docs, "only reads"],
    ["fetch", other, "doesn't reach"],
    ["fetch", [...app, ...[remote("fork", "https://github.com/x/y")]], "reach"],
    ["push https://github.com/me/other main", app, "doesn't reach"],
    ["push --repo=https://github.com/me/other", app, "isn't available"],
    ["fetch --recurse-submodules origin", app, "isn't available"],
    ["fetch upstream", app, "Name the repository"],
    ["clone me/app", app, "doesn't reach"],
    ["clone -b me/app https://github.com/me/other", app, "doesn't reach"],
    ["ls-remote https://github.com.evil.test/me/app", app, "doesn't reach"],
    [
        "push origin",
        [...app, ["remote.origin.pushurl", "https://github.com/x/y"]],
        "doesn't reach",
    ],
    [
        "fetch",
        [...app, ["branch.main.remote", "https://github.com/x/y"]],
        "doesn't reach",
    ],
] as [string, GitSetting[], string][])(
    "git %s is refused",
    (command, settings, why) =>
        expect(() => git(command, settings)).toThrow(why),
);

it("knows the settings that would give the login away", () => {
    expect(unsafeSetting([...app, ["http.postbuffer", "1"]])).toBeNull();
    for (const key of [
        "url.https://evil.test/.insteadof",
        "http.proxy",
        "http.https://github.com/.sslverify",
        "remote.origin.uploadpack",
        "remotes.origin",
        "core.alternateRefsCommand",
    ])
        expect(unsafeSetting([[key, "x"]])).toBe(key);
});

it("tells the repository of a gh command", () => {
    expect(gh("pr list")).toBe("me/app");
    expect(gh("pr list -R Me/Docs")).toBe("me/docs");
    expect(gh("issue view https://github.com/me/docs/issues/3")).toBe("me/app");
    expect(gh("repo view me/docs --json name")).toBe("me/docs");
    expect(gh("api repos/me/docs/pulls?state=open")).toBe("me/docs");
    expect(gh("api repos/{owner}/{repo}/pulls")).toBe("me/app");
    expect(gh("search code hello --repo me/docs")).toBe("me/docs");
    expect(gh('pr list --jq ".[] | select(.draft)"')).toBe("me/app");
    expect(gh('issue create --title "Bug (again)" --body x', "write")).toBe(
        "me/app",
    );
});

it.each([
    ["pr list", "read", other],
    ["pr list", "read", []],
    ["pr list -R me/other", "read", app],
    ["pr list -Rme/other", "read", app],
    ["pr list -wRme/other", "read", app],
    ["pr list --repo=me/other", "read", app],
    ["pr list -R me/app -R me/other", "read", app],
    ["pr list -R evil.test/me/app", "read", app],
    ["pr view https://github.com/me/other/pull/1", "read", app],
    ["pr view https://x@github.com/me/other/pull/1", "read", app],
    ["issue view me/other#3", "read", app],
    ["issue create --title x", "write", docs],
    ["pr -R me/app list", "read", app],
    ["issue transfer 3 me/other", "write", app],
    ["issue list --search repo:me/other", "read", app],
    ["search issues repo:me/other --repo me/app", "read", app],
    ["search issues hello", "read", app],
    ["search issues hello --owner me --repo me/app", "read", app],
    ["repo view", "read", app],
    ["repo view me/other", "read", app],
    ["repo list", "read", app],
    ["repo delete me/app", "write", app],
    ["status", "read", app],
    ["api user/repos", "read", app],
    ["api graphql", "write", app],
    ["api repos/me/app/../other", "read", app],
    ["api repos/me/app%2f..", "read", app],
    ["api repos/me/other", "read", app],
    ["gist list", "read", app],
    ["secret set X", "write", app],
] as [string, "read" | "write", GitSetting[]][])(
    "gh %s is refused",
    (command, access, settings) =>
        expect(() => gh(command, access, settings)).toThrow(),
);
