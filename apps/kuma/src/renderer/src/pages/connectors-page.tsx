import { act, useApi } from "#/api";
import type { CliPreset } from "#/blocks/access-forms";
import {
    CLI_PRESETS,
    CliForm,
    GithubForm,
    KubernetesForm,
} from "#/blocks/access-forms";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import {
    AddMcpForm,
    GoogleClientForm,
    LocalToolForm,
    NEW_TOOL,
} from "#/blocks/connector-forms";
import {
    AddButton,
    Catalogue,
    CatalogueTile,
    Mark,
    Row,
    RowAction,
    RowDelete,
    Rows,
    Section,
    Status,
} from "#/blocks/rows";
import { Page } from "#/layouts/page";
import type { CatalogEntry, Connector, LocalTool } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import { Dialog, DialogContent } from "@monsieurtis/ui/components/dialog";
import { Switch } from "@monsieurtis/ui/components/switch";
import type { LucideIcon } from "lucide-react";
import {
    AppWindowIcon,
    CalendarIcon,
    FolderIcon,
    GitBranchIcon,
    MailIcon,
    PencilIcon,
    ShipWheelIcon,
    SquareTerminalIcon,
    WrenchIcon,
} from "lucide-react";
import { useState } from "react";

/** For names that start with the same letter. */
const APP_ICONS: Record<string, LucideIcon> = {
    Gmail: MailIcon,
    "Google Drive": FolderIcon,
    "Google Calendar": CalendarIcon,
};

type Form =
    | "mcp"
    | { google: CatalogEntry }
    | "github"
    | "kubernetes"
    | "cli"
    | { preset: CliPreset }
    | { tool: LocalTool; isNew: boolean };

export const ConnectorsPage = () => {
    const { data: connectors = [] } = useApi("listConnectors");
    const { data: tools = [] } = useApi("listLocalTools");
    const { data: catalog = [] } = useApi("listCatalog");
    const { data: hasGoogleClient = false } = useApi("hasGoogleClient");
    const [form, setForm] = useState<Form | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    const [adding, setAdding] = useState<string | null>(null);

    const remove = (connector: Connector) =>
        setDeletion({
            title: `Remove ${connector.name}?`,
            detail: "Its sign-in is deleted from Kuma.",
            action: "Remove",
            run: () => act("removeConnector", connector.id),
        });
    const addFromCatalog = async (name: string, url: string) => {
        setAdding(name);
        await act("addMcpConnector", {
            name,
            config: { transport: "http", url },
        });
        setAdding(null);
    };

    const list = (types: Connector["type"][]) => (
        <Rows>
            {connectors
                .filter((c) => types.includes(c.type))
                .map((connector) => (
                    <ConnectorRow
                        key={connector.id}
                        connector={connector}
                        onSignIn={() => setForm("github")}
                        onRemove={() => remove(connector)}
                    />
                ))}
        </Rows>
    );
    const available = catalog.filter(
        (entry) =>
            !connectors.some((c) => c.name === entry.name && c.type === "mcp"),
    );

    return (
        <Page title="Connectors">
            <Section
                title="Apps"
                action={
                    <AddButton onClick={() => setForm("mcp")}>
                        Add MCP server
                    </AddButton>
                }
            >
                {list(["mcp"])}
                {(["Google", "Workspace", "Coding"] as const).map(
                    (category) => (
                        <Catalogue key={category} title={category}>
                            {available
                                .filter((e) => e.category === category)
                                .map((entry) => (
                                    <CatalogueTile
                                        key={entry.name}
                                        name={entry.name}
                                        description={entry.description}
                                        icon={APP_ICONS[entry.name]}
                                        busy={adding === entry.name}
                                        disabled={adding !== null}
                                        onConnect={() =>
                                            entry.needsClient &&
                                            !hasGoogleClient
                                                ? setForm({ google: entry })
                                                : void addFromCatalog(
                                                      entry.name,
                                                      entry.url,
                                                  )
                                        }
                                    />
                                ))}
                        </Catalogue>
                    ),
                )}
            </Section>

            <Section
                title="Accounts and CLIs"
                action={
                    <AddButton onClick={() => setForm("cli")}>
                        Add CLI
                    </AddButton>
                }
            >
                {list(["cli"])}
                <Catalogue title="Connect">
                    <CatalogueTile
                        name="GitHub"
                        icon={GitBranchIcon}
                        description="Repositories, with gh and git"
                        onConnect={() => setForm("github")}
                    />
                    <CatalogueTile
                        name="Kubernetes"
                        icon={ShipWheelIcon}
                        description="A cluster, with kubectl"
                        onConnect={() => setForm("kubernetes")}
                    />
                    {CLI_PRESETS.map((preset) => (
                        <CatalogueTile
                            key={preset.binary}
                            name={preset.name}
                            description={preset.description}
                            onConnect={() => setForm({ preset })}
                        />
                    ))}
                </Catalogue>
            </Section>

            <Section
                title="Kuma CLI"
                action={
                    <AddButton
                        onClick={() => setForm({ tool: NEW_TOOL, isNew: true })}
                    >
                        New tool
                    </AddButton>
                }
            >
                <Rows empty="No tools yet">
                    {tools.map((tool) => (
                        <Row
                            key={tool.name}
                            icon={<Mark name={tool.name} icon={WrenchIcon} />}
                            name={tool.name}
                            status={
                                tool.author === "agent" &&
                                !tool.enabled && (
                                    <Status tone="attention">To review</Status>
                                )
                            }
                            detail={tool.description}
                        >
                            <RowAction
                                label={`Edit ${tool.name}`}
                                icon={PencilIcon}
                                onClick={() => setForm({ tool, isNew: false })}
                            />
                            <Switch
                                className="mx-2"
                                aria-label={`${tool.name} on`}
                                checked={tool.enabled}
                                onCheckedChange={(enabled) =>
                                    // Turning it on means having read it.
                                    enabled && tool.author === "agent"
                                        ? setForm({ tool, isNew: false })
                                        : void act("saveLocalTool", {
                                              ...tool,
                                              enabled,
                                          })
                                }
                            />
                            <RowDelete
                                label={`Delete ${tool.name}`}
                                onClick={() =>
                                    setDeletion({
                                        title: `Delete "${tool.name}"?`,
                                        run: () =>
                                            act("deleteLocalTool", tool.name),
                                    })
                                }
                            />
                        </Row>
                    ))}
                </Rows>
                <code className="selectable text-xs text-muted-foreground">
                    ~/.kuma/bin/kuma run &lt;tool&gt;
                </code>
            </Section>

            <Section title="Built-in">{list(["builtin"])}</Section>

            <Dialog
                open={form !== null}
                onOpenChange={(open) => !open && setForm(null)}
            >
                <DialogContent
                    aria-describedby={undefined}
                    className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
                >
                    {form === "mcp" && (
                        <AddMcpForm onDone={() => setForm(null)} />
                    )}
                    {form === "cli" && <CliForm onDone={() => setForm(null)} />}
                    {form === "github" && (
                        <GithubForm onDone={() => setForm(null)} />
                    )}
                    {form === "kubernetes" && (
                        <KubernetesForm onDone={() => setForm(null)} />
                    )}
                    {form !== null &&
                        typeof form === "object" &&
                        "preset" in form && (
                            <CliForm
                                preset={form.preset}
                                onDone={() => setForm(null)}
                            />
                        )}
                    {form !== null &&
                        typeof form === "object" &&
                        "google" in form && (
                            <GoogleClientForm
                                entry={form.google}
                                onDone={() => setForm(null)}
                            />
                        )}
                    {form !== null &&
                        typeof form === "object" &&
                        "tool" in form && (
                            <LocalToolForm
                                initial={form.tool}
                                isNew={form.isNew}
                                onDone={() => setForm(null)}
                            />
                        )}
                </DialogContent>
            </Dialog>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </Page>
    );
};

const STATUS: Record<
    Connector["status"],
    { tone: "ready" | "busy" | "attention" | "off" | "error"; label: string }
> = {
    ready: { tone: "ready", label: "Ready" },
    connecting: { tone: "busy", label: "Connecting" },
    waiting: { tone: "attention", label: "Waiting for sign-in" },
    "sign-in": { tone: "attention", label: "Signed out" },
    missing: { tone: "off", label: "Not installed" },
    error: { tone: "error", label: "Not connected" },
};

const ICONS: Record<Connector["type"], LucideIcon | undefined> = {
    mcp: undefined,
    cli: SquareTerminalIcon,
    local: WrenchIcon,
    builtin: AppWindowIcon,
};

const ConnectorRow = ({
    connector,
    onSignIn,
    onRemove,
}: {
    connector: Connector;
    onSignIn: () => void;
    onRemove: () => void;
}) => {
    const { tone, label } = STATUS[connector.status];
    const action =
        connector.status === "missing"
            ? "Install"
            : connector.type !== "mcp"
              ? null
              : connector.status === "sign-in"
                ? "Sign in"
                : connector.status === "error"
                  ? "Try again"
                  : null;
    return (
        <Row
            icon={
                <Mark
                    name={connector.name}
                    icon={APP_ICONS[connector.name] ?? ICONS[connector.type]}
                />
            }
            name={connector.name}
            status={
                (connector.type !== "builtin" ||
                    connector.status !== "ready") && (
                    <Status tone={tone}>{label}</Status>
                )
            }
            detail={connector.detail ?? connector.description}
        >
            {connector.kind === "github" && connector.status === "sign-in" && (
                <Button size="sm" variant="outline" onClick={onSignIn}>
                    Sign in
                </Button>
            )}
            {action && (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void act("connectConnector", connector.id)}
                >
                    {action}
                </Button>
            )}
            {connector.status === "waiting" && (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void act("cancelConnect", connector.id)}
                >
                    Cancel
                </Button>
            )}
            {connector.removable && (
                <RowDelete
                    label={`Remove ${connector.name}`}
                    onClick={onRemove}
                />
            )}
        </Row>
    );
};
