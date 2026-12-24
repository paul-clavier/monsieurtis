import { describe, expect, it } from "vitest";
import { modeOf, repositoryAccess, repositoryName, setPackage } from "./access";
import type {
    Connector,
    ConnectorGrant,
    Profile,
    ToolAccess,
    ToolMode,
} from "./types";

const tool = (name: string, access: ToolAccess, defaultMode: ToolMode) => ({
    name,
    label: name,
    description: "",
    access,
    defaultMode,
});
const notion: Pick<Connector, "id" | "type" | "tools"> = {
    id: "notion",
    type: "mcp",
    tools: [
        tool("search", "read", "on"),
        tool("fetch", "read", "ask"),
        tool("create", "write", "ask"),
    ],
};
const profile = (grant?: ConnectorGrant, includeAll = false) => ({
    includeAll,
    connectors: (grant ? { notion: grant } : {}) as Profile["connectors"],
});

describe("modeOf", () => {
    it("gives a connector nobody chose only to a profile that includes all", () => {
        expect(modeOf(profile(undefined, true), notion, "search")).toBe("on");
        expect(modeOf(profile(), notion, "search")).toBe("off");
    });

    it("follows the tool, then its package, then the default", () => {
        const grant: ConnectorGrant = {
            enabled: true,
            packages: { read: "on", write: "off" },
            tools: { search: "ask" },
        };
        expect(modeOf(profile(grant), notion, "search")).toBe("ask");
        expect(modeOf(profile(grant), notion, "fetch")).toBe("on");
        expect(modeOf(profile(grant), notion, "create")).toBe("off");
        expect(
            modeOf(profile({ enabled: true, tools: {} }), notion, "fetch"),
        ).toBe("ask");
    });

    it("turns every tool off with its connector", () => {
        const grant = { enabled: false, tools: { search: "on" as const } };
        expect(modeOf(profile(grant, true), notion, "search")).toBe("off");
    });

    it("refuses a tool the connector doesn't have", () => {
        expect(modeOf(profile(undefined, true), notion, "x")).toBe("off");
    });

    it("keeps what was chosen for a CLI before it had packages", () => {
        const kube = {
            id: "notion",
            type: "cli" as const,
            tools: [
                tool("get", "read", "on"),
                tool("delete", "write", "ask"),
                tool("change", "write", "ask"),
            ],
        };
        const grant: ConnectorGrant = {
            enabled: true,
            tools: { read: "ask", change: "off" },
        };
        expect(modeOf(profile(grant), kube, "get")).toBe("ask");
        expect(modeOf(profile(grant), kube, "delete")).toBe("off");
        const opened = setPackage(grant, kube, "write", "on");
        expect(modeOf(profile(opened), kube, "delete")).toBe("on");
        expect(modeOf(profile(opened), kube, "change")).toBe("on");
    });
});

it("setPackage forgets what was set in that package only", () => {
    const grant: ConnectorGrant = {
        enabled: true,
        tools: { search: "off", create: "on" },
        repositories: {},
    };
    expect(setPackage(grant, notion, "read", "on")).toEqual({
        enabled: true,
        packages: { read: "on" },
        tools: { create: "on" },
        repositories: {},
    });
});

it.each([
    ["Owner/Name", "owner/name"],
    ["https://github.com/owner/name.git", "owner/name"],
    ["git@github.com:owner/name.git", "owner/name"],
    ["github.com/owner/my.site/", "owner/my.site"],
    ["https://evil.test/owner/name", null],
    ["https://github.com.evil.test/owner/name", null],
    ["https://me@github.com/owner/name", null],
    ["owner/..", null],
    ["owner", null],
])("repositoryName reads %s as %s", (given, name) =>
    expect(repositoryName(given)).toBe(name),
);

it("an empty list of repositories opens none", () => {
    expect(repositoryAccess(undefined, "a/b")).toBe("write");
    expect(repositoryAccess({}, "a/b")).toBeNull();
    expect(repositoryAccess({ "a/b": "read" }, "A/B")).toBe("read");
});
