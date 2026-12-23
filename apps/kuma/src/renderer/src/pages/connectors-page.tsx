import { act, useApi } from "#/api";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import {
    AddCliForm,
    AddMcpForm,
    LocalToolForm,
    NEW_TOOL,
} from "#/blocks/connector-forms";
import { Page } from "#/layouts/page";
import type { CatalogEntry, Connector, LocalTool } from "#shared/types";
import { Badge } from "@monsieurtis/ui/components/badge";
import { Button } from "@monsieurtis/ui/components/button";
import { Dialog, DialogContent } from "@monsieurtis/ui/components/dialog";
import {
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemGroup,
    ItemTitle,
} from "@monsieurtis/ui/components/item";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { Switch } from "@monsieurtis/ui/components/switch";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

type Form =
    | "mcp"
    | { token: CatalogEntry }
    | "cli"
    | { tool: LocalTool; isNew: boolean };

export const ConnectorsPage = () => {
    const { data: connectors = [] } = useApi("listConnectors");
    const { data: tools = [] } = useApi("listLocalTools");
    const { data: catalog = [] } = useApi("listCatalog");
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
        <ItemGroup className="gap-2">
            {connectors
                .filter((c) => types.includes(c.type))
                .map((connector) => (
                    <ConnectorRow
                        key={connector.id}
                        connector={connector}
                        onRemove={() => remove(connector)}
                    />
                ))}
        </ItemGroup>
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
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setForm("mcp")}
                    >
                        <PlusIcon /> Add MCP server
                    </Button>
                }
            >
                {list(["mcp"])}
                {(["Workspace", "Coding"] as const).map((category) => (
                    <div key={category} className="flex flex-col gap-2">
                        <h3 className="text-xs text-muted-foreground">
                            {category}
                        </h3>
                        <div className="grid grid-cols-2 gap-2">
                            {available
                                .filter((e) => e.category === category)
                                .map((entry) => (
                                    <Item
                                        key={entry.name}
                                        variant="muted"
                                        size="sm"
                                    >
                                        <ItemContent>
                                            <ItemTitle>{entry.name}</ItemTitle>
                                            <ItemDescription>
                                                {entry.description}
                                            </ItemDescription>
                                        </ItemContent>
                                        <ItemActions>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={adding !== null}
                                                onClick={() =>
                                                    entry.needsToken
                                                        ? setForm({
                                                              token: entry,
                                                          })
                                                        : void addFromCatalog(
                                                              entry.name,
                                                              entry.url,
                                                          )
                                                }
                                            >
                                                {adding === entry.name && (
                                                    <Spinner />
                                                )}
                                                Connect
                                            </Button>
                                        </ItemActions>
                                    </Item>
                                ))}
                        </div>
                    </div>
                ))}
            </Section>

            <Section
                title="CLIs"
                action={
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setForm("cli")}
                    >
                        <PlusIcon /> Add CLI
                    </Button>
                }
            >
                {list(["cli"])}
            </Section>

            <Section
                title="Kuma CLI"
                action={
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setForm({ tool: NEW_TOOL, isNew: true })}
                    >
                        <PlusIcon /> New tool
                    </Button>
                }
            >
                <ItemGroup className="gap-2">
                    {tools.map((tool) => (
                        <Item key={tool.name} variant="outline" size="sm">
                            <ItemContent>
                                <ItemTitle>
                                    {tool.name}
                                    {tool.author === "agent" &&
                                        !tool.enabled && (
                                            <Badge variant="secondary">
                                                To review
                                            </Badge>
                                        )}
                                </ItemTitle>
                                <ItemDescription>
                                    {tool.description}
                                </ItemDescription>
                            </ItemContent>
                            <ItemActions>
                                <Switch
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
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label={`Edit ${tool.name}`}
                                    onClick={() =>
                                        setForm({ tool, isNew: false })
                                    }
                                >
                                    <PencilIcon />
                                </Button>
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    className="text-destructive"
                                    aria-label={`Delete ${tool.name}`}
                                    onClick={() =>
                                        setDeletion({
                                            title: `Delete "${tool.name}"?`,
                                            run: () =>
                                                act(
                                                    "deleteLocalTool",
                                                    tool.name,
                                                ),
                                        })
                                    }
                                >
                                    <Trash2Icon />
                                </Button>
                            </ItemActions>
                        </Item>
                    ))}
                </ItemGroup>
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
                    {form === "cli" && (
                        <AddCliForm onDone={() => setForm(null)} />
                    )}
                    {form !== null &&
                        typeof form === "object" &&
                        "token" in form && (
                            <AddMcpForm
                                initial={form.token}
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

const Section = ({
    title,
    action,
    children,
}: {
    title: string;
    action?: ReactNode;
    children: ReactNode;
}) => (
    <section className="flex flex-col gap-3">
        <div className="flex min-h-8 items-center justify-between">
            <h2 className="font-medium">{title}</h2>
            {action}
        </div>
        {children}
    </section>
);

const STATUS: Record<Connector["status"], string> = {
    ready: "Ready",
    connecting: "Connecting",
    "sign-in": "Signed out",
    missing: "Not installed",
    error: "Not connected",
};

const ConnectorRow = ({
    connector,
    onRemove,
}: {
    connector: Connector;
    onRemove: () => void;
}) => (
    <Item variant="outline" size="sm">
        <ItemContent className="min-w-0">
            <ItemTitle>
                {connector.name}
                {(connector.type !== "builtin" ||
                    connector.status !== "ready") && (
                    <Badge
                        variant={
                            connector.status === "error"
                                ? "destructive"
                                : "secondary"
                        }
                    >
                        {STATUS[connector.status]}
                    </Badge>
                )}
            </ItemTitle>
            <ItemDescription className="truncate">
                {connector.detail ?? connector.description}
            </ItemDescription>
        </ItemContent>
        <ItemActions>
            {connector.status === "missing" && (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void act("connectConnector", connector.id)}
                >
                    Install
                </Button>
            )}
            {connector.type === "mcp" &&
                (connector.status === "sign-in" ||
                    connector.status === "error") && (
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                            void act("connectConnector", connector.id)
                        }
                    >
                        {connector.status === "sign-in"
                            ? "Sign in"
                            : "Reconnect"}
                    </Button>
                )}
            {connector.removable && (
                <Button
                    size="icon-sm"
                    variant="ghost"
                    className="text-destructive"
                    aria-label={`Remove ${connector.name}`}
                    onClick={onRemove}
                >
                    <Trash2Icon />
                </Button>
            )}
        </ItemActions>
    </Item>
);
