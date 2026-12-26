import { act, useApi } from "#/api";
import { CliForm, GithubForm, KubernetesForm } from "#/blocks/access-forms";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { AddMcpForm, ProviderForm, RenameForm } from "#/blocks/connector-forms";
import { ConnectorMark } from "#/blocks/connector-mark";
import { KeyRow } from "#/blocks/keys";
import { AllProviders, ProviderPicker } from "#/blocks/provider-list";
import {
    AddButton,
    Row,
    RowAction,
    RowDelete,
    Rows,
    Section,
    Status,
} from "#/blocks/rows";
import { Page } from "#/layouts/page";
import { freeName } from "#/utils/connectors";
import type { ConnectorProvider } from "#shared/connector-providers";
import { connectorProvider } from "#shared/connector-providers";
import type { Connector } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import { Dialog, DialogContent } from "@monsieurtis/ui/components/dialog";
import { cn } from "@monsieurtis/ui/lib/utils";
import { PencilIcon } from "lucide-react";
import { useState } from "react";

type Form =
    | { is: "mcp" | "cli" | "all" }
    | { is: "connect"; provider: ConnectorProvider }
    | { is: "rename"; connector: Connector };

export const ConnectorsPage = () => {
    const { data: connectors = [] } = useApi("listConnectors");
    const { data: hasGoogleClient = false } = useApi("hasGoogleClient");
    const [form, setForm] = useState<Form | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);

    const connect = (provider: ConnectorProvider) =>
        setForm({ is: "connect", provider });
    const picking = {
        connectors,
        onPick: connect,
        onCustom: () => setForm({ is: "mcp" }),
    };
    const remove = (connector: Connector) =>
        setDeletion({
            title: `Remove ${connector.name}?`,
            detail: "Its sign-in is deleted from Kuma.",
            action: "Remove",
            run: () => act("removeConnector", connector.id),
        });
    const own = connectors.filter((c) => c.type === "mcp" || c.type === "cli");

    return (
        <Page title="Connectors">
            <Section title="Connected">
                <Rows empty="Nothing yet. Choose a provider below">
                    {own.map((connector) => (
                        <ConnectedRow
                            key={connector.id}
                            connector={connector}
                            onSignIn={() => {
                                const github = connectorProvider("github");
                                if (github) connect(github);
                            }}
                            onRename={() =>
                                setForm({ is: "rename", connector })
                            }
                            onRemove={() => remove(connector)}
                        />
                    ))}
                </Rows>
            </Section>

            <Section
                title="Providers"
                action={
                    <div className="flex gap-2">
                        <AddButton onClick={() => setForm({ is: "cli" })}>
                            Add CLI
                        </AddButton>
                        <AddButton onClick={() => setForm({ is: "mcp" })}>
                            Add MCP server
                        </AddButton>
                    </div>
                }
            >
                <ProviderPicker
                    {...picking}
                    onBrowse={() => setForm({ is: "all" })}
                />
            </Section>

            <Section title="Built into Kuma">
                <Rows>
                    {connectors
                        .filter((c) => c.type === "builtin")
                        .map((connector) => (
                            <Row
                                key={connector.id}
                                icon={<ConnectorMark connector={connector} />}
                                name={connector.name}
                                detail={
                                    connector.detail ?? connector.description
                                }
                            />
                        ))}
                </Rows>
                {hasGoogleClient && (
                    <Rows>
                        <KeyRow name="google" />
                    </Rows>
                )}
            </Section>

            <Dialog
                open={form !== null}
                onOpenChange={(open) => !open && setForm(null)}
            >
                <DialogContent
                    aria-describedby={undefined}
                    className={cn(
                        "max-h-[90vh] overflow-y-auto",
                        form?.is === "all" ? "sm:max-w-3xl" : "sm:max-w-xl",
                    )}
                >
                    {form?.is === "all" && <AllProviders {...picking} />}
                    {form && form.is !== "all" && (
                        <FormOf
                            form={form}
                            connectors={connectors}
                            hasGoogleClient={hasGoogleClient}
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

const FormOf = ({
    form,
    connectors,
    hasGoogleClient,
    onDone,
}: {
    form: Form;
    connectors: Connector[];
    hasGoogleClient: boolean;
    onDone: () => void;
}) => {
    if (form.is === "rename")
        return <RenameForm connector={form.connector} onDone={onDone} />;
    if (form.is === "cli") return <CliForm onDone={onDone} />;
    if (form.is !== "connect") return <AddMcpForm onDone={onDone} />;

    const { provider } = form;
    const { setup } = provider;
    const name = freeName(provider.name, connectors);
    if (setup.by === "github") return <GithubForm onDone={onDone} />;
    if (setup.by === "kubernetes") return <KubernetesForm onDone={onDone} />;
    if (setup.by === "cli")
        return (
            <CliForm
                preset={{ ...setup, provider: provider.name, name }}
                onDone={onDone}
            />
        );
    return (
        <ProviderForm
            provider={provider}
            suggestedName={name}
            needsClient={provider.category === "Google" && !hasGoogleClient}
            onDone={onDone}
        />
    );
};

const STATUS: Record<
    Connector["status"],
    { tone: "ready" | "busy" | "attention" | "error"; label: string }
> = {
    ready: { tone: "ready", label: "Ready" },
    connecting: { tone: "busy", label: "Connecting" },
    waiting: { tone: "attention", label: "Waiting for sign-in" },
    "sign-in": { tone: "attention", label: "Signed out" },
    error: { tone: "error", label: "Not connected" },
};

/** The provider and the account, or why it doesn't work. */
const about = (connector: Connector): string => {
    const { name, status, detail, description, account } = connector;
    if (status === "error" && detail) return detail;
    const provider = connectorProvider(connector.provider ?? null)?.name;
    const parts = [
        ...(provider && provider !== name ? [provider] : []),
        ...(account ? [account] : []),
    ];
    return parts.join(" · ") || description;
};

const ConnectedRow = ({
    connector,
    onSignIn,
    onRename,
    onRemove,
}: {
    connector: Connector;
    onSignIn: () => void;
    onRename: () => void;
    onRemove: () => void;
}) => {
    const { id, name, type, kind, status } = connector;
    const { tone, label } = STATUS[status];
    const again =
        status === "sign-in"
            ? "Sign in"
            : status === "error" && type === "mcp"
              ? "Try again"
              : null;
    return (
        <Row
            icon={<ConnectorMark connector={connector} />}
            name={name}
            status={<Status tone={tone}>{label}</Status>}
            detail={about(connector)}
        >
            {again && (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                        kind === "github"
                            ? onSignIn()
                            : void act("connectConnector", id)
                    }
                >
                    {again}
                </Button>
            )}
            {status === "waiting" && (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void act("cancelConnect", id)}
                >
                    Cancel
                </Button>
            )}
            <RowAction
                label={`Rename ${name}`}
                icon={PencilIcon}
                onClick={onRename}
            />
            <RowDelete label={`Remove ${name}`} onClick={onRemove} />
        </Row>
    );
};
