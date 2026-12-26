import { expect, it } from "vitest";
import { refusal } from "./cli";

it.each([
    "gh auth token",
    "kubectl config view --raw",
    "kubectl -n web config view",
    "git credential fill",
    "git credential-osxkeychain get",
    "git -c credential.helper=x push",
])("%s never runs", (command) => {
    const [binary = "", ...args] = command.split(" ");
    expect(refusal(binary, args)).toBeTruthy();
});

it("lets the rest through", () => {
    expect(refusal("gh", ["pr", "list"])).toBeNull();
    expect(refusal("kubectl", ["get", "configmaps"])).toBeNull();
});
