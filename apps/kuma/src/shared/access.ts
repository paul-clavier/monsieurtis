/** What a profile lets a connector do: read by the app and by its window. */
import type {
    Connector,
    ConnectorGrant,
    Profile,
    RepositoryAccess,
    ToolAccess,
    ToolMode,
} from "./types";

type Tools = Pick<Connector, "type" | "tools">;

/** The mode a whole package was given, or null when nobody chose one. */
const packageMode = (
    grant: ConnectorGrant | undefined,
    connector: Tools,
    access: ToolAccess,
): ToolMode | null =>
    grant?.packages?.[access] ??
    // An access of type `cli` once had these two tools, and no packages.
    (connector.type === "cli"
        ? grant?.tools[access === "read" ? "read" : "change"]
        : null) ??
    null;

/** The mode of one tool, in a connector that is on. */
export const toolMode = (
    grant: ConnectorGrant | undefined,
    connector: Tools,
    toolName: string,
): ToolMode => {
    const tool = connector.tools.find((t) => t.name === toolName);
    if (!tool) return "off";
    return (
        grant?.tools[toolName] ??
        packageMode(grant, connector, tool.access) ??
        tool.defaultMode
    );
};

export const modeOf = (
    profile: Pick<Profile, "includeAll" | "connectors">,
    connector: Tools & Pick<Connector, "id">,
    toolName: string,
): ToolMode => {
    const grant = profile.connectors[connector.id];
    if (!(grant?.enabled ?? profile.includeAll)) return "off";
    return toolMode(grant, connector, toolName);
};

/** Gives a mode to a whole package: what was set tool by tool is forgotten. */
export const setPackage = (
    grant: ConnectorGrant,
    connector: Tools,
    access: ToolAccess,
    mode: ToolMode,
): ConnectorGrant => {
    const inside = new Set(
        connector.tools.filter((t) => t.access === access).map((t) => t.name),
    );
    return {
        ...grant,
        packages: { ...grant.packages, [access]: mode },
        tools: Object.fromEntries(
            Object.entries(grant.tools).filter(([name]) => !inside.has(name)),
        ),
    };
};

/** `owner/name`, from what people paste: an address, or the name itself. */
export const repositoryName = (text: string): string | null => {
    const name =
        /^(?:(?:https:\/\/)?(?:www\.)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)?([\w-]+\/[\w.-]+?)(?:\.git)?\/?$/i.exec(
            text.trim(),
        )?.[1];
    return name && !/\/\.{1,2}$/.test(name) ? name.toLowerCase() : null;
};

/** What a profile's list says of a repository. Without a list, all are open. */
export const repositoryAccess = (
    repositories: Record<string, RepositoryAccess> | undefined,
    name: string,
): RepositoryAccess | null =>
    repositories ? (repositories[name.toLowerCase()] ?? null) : "write";
