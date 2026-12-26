import { expect, it } from "vitest";
import {
    commandTool,
    GITHUB_TOOLS,
    KUBERNETES_TOOLS,
    toolsOf,
} from "./cli-commands";

const toolFor = (command: string) => {
    const [binary = "", ...args] = command.split(" ");
    return commandTool(
        binary === "kubectl" ? KUBERNETES_TOOLS : GITHUB_TOOLS,
        binary,
        args,
    );
};

it.each([
    ["git status -s", "history"],
    ["git log --oneline -5", "history"],
    ["git clone https://github.com/a/b --depth 1", "download"],
    ["git fetch origin main", "download"],
    ["gh pr view 12", "pull-requests"],
    ["gh repo read-file README.md -R a/b", "repositories"],
    ["kubectl get pods -n web", "get"],
    ["kubectl get pods --output=yaml", "get"],
    ["kubectl describe pod web-1", "describe"],
    ["kubectl logs -f web-1", "logs"],
])("%s only looks: %s", (command, name) =>
    expect(toolFor(command)).toMatchObject({ access: "read", name }),
);

it.each([
    ["git push origin main", "push"],
    ["git -c alias.status=!sh status", "change"],
    ["git diff --output=/tmp/x", "change"],
    ["git diff --ext-diff", "change"],
    ["git clone https://github.com/a/b ../elsewhere", "change"],
    ["git clone -c core.fsmonitor=x https://github.com/a/b", "change"],
    ["git fetch --upload-pack=x origin", "change"],
    ["gh pr merge 12", "merge"],
    ["gh pr create --fill", "change-pull-requests"],
    ["gh pr view 12 --web", "change-pull-requests"],
    ["gh repo read-file a -o /tmp/x", "change"],
    ["gh api user", "change"],
    ["kubectl delete pod x", "delete"],
    ["kubectl get secrets", "secrets"],
    ["kubectl get secret/db -o yaml", "secrets"],
    ["kubectl get pods,secrets", "secrets"],
    ["kubectl get -f secret.yaml", "change"],
    ["kubectl get --raw /api", "change"],
    ["kubectl get pods --server=https://elsewhere.test", "change"],
    ["kubectl get pods -s https://elsewhere.test", "change"],
])("%s is a change: %s", (command, name) =>
    expect(toolFor(command)).toMatchObject({ access: "write", name }),
);

it("offers a program with the tools it may need", () => {
    const names = toolsOf(GITHUB_TOOLS, "git").map((t) => t.name);
    expect(names).toEqual(["history", "download", "commit", "push", "change"]);
});
