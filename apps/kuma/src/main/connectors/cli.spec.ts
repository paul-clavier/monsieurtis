import { expect, it } from "vitest";
import { CLI_CATALOG, isReadOnly } from "./cli";

const check = (command: string) => {
    const [binary, ...args] = command.split(" ");
    return isReadOnly(
        CLI_CATALOG.find((cli) => cli.binary === binary)!.readOnly,
        args,
    );
};

it.each([
    "git status",
    "git log --oneline -5",
    "kubectl get pods -n web",
    "kubectl get pods --output=yaml",
    "gh pr view 12",
])("%s only looks", (command) => expect(check(command)).toBe(true));

it.each([
    "git push origin main",
    "git -c alias.status=!sh status",
    "git diff --output=/tmp/x",
    "git diff --ext-diff",
    "kubectl delete pod x",
    "kubectl get secrets",
    "kubectl get secret/db -o yaml",
    "kubectl get pods,secrets",
    "kubectl get --raw /api",
    "gh pr merge 12",
    "gh pr view 12 --web",
    "aws s3 rm x",
    "op item get x",
])("%s counts as a change", (command) => expect(check(command)).toBe(false));
