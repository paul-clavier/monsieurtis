import { act } from "#/api";
import type { ConnectorProvider } from "#shared/connector-providers";
import { grafanaUrl } from "#shared/connector-providers";
import type { Connector, LocalTool, NewMcpConnector } from "#shared/types";
import { MCP_REDIRECT_URL } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import {
    Field,
    FieldDescription,
    FieldGroup,
    FieldLabel,
} from "@monsieurtis/ui/components/field";
import { Input } from "@monsieurtis/ui/components/input";
import { Tabs, TabsList, TabsTrigger } from "@monsieurtis/ui/components/tabs";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { cn } from "@monsieurtis/ui/lib/utils";
import { ExternalLinkIcon, PlusIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { toast } from "sonner";
import { KeyGuide } from "./key-guide";

export const Form = ({
    title,
    action,
    ready,
    onSave,
    onDone,
    children,
}: {
    title: string;
    action: string;
    ready: boolean;
    onSave: () => Promise<{ ok: boolean }>;
    onDone: () => void;
    children: ReactNode;
}) => {
    const [saving, setSaving] = useState(false);
    const save = async () => {
        setSaving(true);
        const { ok } = await onSave();
        setSaving(false);
        if (ok) onDone();
    };
    return (
        <form
            className="flex min-w-0 flex-col gap-5"
            onSubmit={(e) => {
                e.preventDefault();
                void save();
            }}
        >
            <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
            </DialogHeader>
            <FieldGroup>{children}</FieldGroup>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onDone}>
                    Cancel
                </Button>
                <Button type="submit" disabled={!ready || saving}>
                    {action}
                </Button>
            </DialogFooter>
        </form>
    );
};

export const TextField = ({
    label,
    value,
    onChange,
    ...props
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    type?: string;
    disabled?: boolean;
}) => (
    <Field>
        <FieldLabel htmlFor={label}>{label}</FieldLabel>
        <Input
            id={label}
            autoComplete="off"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            {...props}
        />
    </Field>
);

/** `KEY=value` lines. */
const parseEnv = (text: string): Record<string, string> =>
    Object.fromEntries(
        text
            .split("\n")
            .filter((line) => line.includes("="))
            .map((line) => {
                const at = line.indexOf("=");
                return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
            }),
    );

/** Splits a command line on spaces, keeping what is in quotes together. */
const splitWords = (line: string): string[] =>
    [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(
        (m) => m[1] ?? m[2] ?? m[3] ?? "",
    );

const toClient = (id: string, secret: string) =>
    id.trim()
        ? { id: id.trim(), secret: secret.trim() || undefined }
        : undefined;

/** What to give the server where Kuma is registered with it. */
const RedirectUrl = () => (
    <Field>
        <FieldLabel htmlFor="redirect-url">Redirect URL</FieldLabel>
        <CopyField id="redirect-url" value={MCP_REDIRECT_URL} />
    </Field>
);

export const CopyField = ({
    id,
    value,
    large = false,
}: {
    id: string;
    value: string;
    large?: boolean;
}) => (
    <div className="flex gap-2">
        <Input
            id={id}
            readOnly
            value={value}
            className={cn(
                "font-mono text-xs",
                large && "h-12 text-center text-xl tracking-widest md:text-xl",
            )}
        />
        <Button
            type="button"
            variant="outline"
            className={cn(large && "h-12")}
            onClick={() => {
                void navigator.clipboard.writeText(value);
                toast.success("Copied");
            }}
        >
            Copy
        </Button>
    </div>
);

/** Connects an account at a provider that has an MCP server. */
export const ProviderForm = ({
    provider,
    suggestedName,
    needsClient,
    onDone,
}: {
    provider: ConnectorProvider;
    suggestedName: string;
    /** Google only lets in apps registered in someone's Google Cloud project. */
    needsClient: boolean;
    onDone: () => void;
}) => {
    const { setup } = provider;
    const [name, setName] = useState(suggestedName);
    const [stack, setStack] = useState("");
    const [id, setId] = useState("");
    const [secret, setSecret] = useState("");
    const url = setup.by === "mcp" ? setup.url : grafanaUrl(stack);
    return (
        <Form
            title={`Connect ${provider.name}`}
            action="Connect"
            ready={
                name.trim() !== "" &&
                url !== null &&
                (!needsClient || (id.trim() !== "" && secret.trim() !== ""))
            }
            onSave={() =>
                act("addMcpConnector", {
                    name: name.trim(),
                    config: { transport: "http", url: url ?? "" },
                    client: needsClient ? toClient(id, secret) : undefined,
                })
            }
            onDone={onDone}
        >
            <Field>
                <FieldLabel htmlFor="connector-name">Name</FieldLabel>
                <Input
                    id="connector-name"
                    autoComplete="off"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
                <FieldDescription>
                    Tells your accounts apart, like “{provider.name} Work”
                </FieldDescription>
            </Field>
            {setup.by === "grafana" && (
                <Field>
                    <FieldLabel htmlFor="grafana">
                        Address of your Grafana
                    </FieldLabel>
                    <Input
                        id="grafana"
                        autoComplete="off"
                        placeholder="my-team.grafana.net"
                        value={stack}
                        onChange={(e) => setStack(e.target.value)}
                    />
                    <FieldDescription>
                        On Grafana Cloud. For one you host, add its own MCP
                        server
                    </FieldDescription>
                </Field>
            )}
            {needsClient && (
                <>
                    <p className="text-sm text-muted-foreground">
                        Google asks each person to create their own client, once
                        for Gmail, Drive and Calendar. Pick “Desktop app”, then
                        paste its ID and secret here.
                    </p>
                    <Button
                        type="button"
                        variant="outline"
                        className="self-start"
                        onClick={() =>
                            void act(
                                "openExternal",
                                "https://console.cloud.google.com/auth/overview/personal?apis=ws,wsmcp&clientType=desktop&isAgent=true",
                            )
                        }
                    >
                        <ExternalLinkIcon /> Create a client at Google
                    </Button>
                    <KeyGuide name="google" />
                    <TextField
                        label="Client ID"
                        placeholder="….apps.googleusercontent.com"
                        value={id}
                        onChange={setId}
                    />
                    <TextField
                        label="Client secret"
                        type="password"
                        value={secret}
                        onChange={setSecret}
                    />
                </>
            )}
            <p className="text-sm text-muted-foreground">
                {provider.name} opens in your browser if it needs you to sign
                in: choose the account there.
            </p>
        </Form>
    );
};

export const RenameForm = ({
    connector,
    onDone,
}: {
    connector: Connector;
    onDone: () => void;
}) => {
    const [name, setName] = useState(connector.name);
    return (
        <Form
            title={`Rename ${connector.name}`}
            action="Rename"
            ready={name.trim() !== ""}
            onSave={() => act("renameConnector", connector.id, name)}
            onDone={onDone}
        >
            <TextField label="Name" value={name} onChange={setName} />
        </Form>
    );
};

export const AddMcpForm = ({ onDone }: { onDone: () => void }) => {
    const [transport, setTransport] = useState("http");
    const [name, setName] = useState("");
    const [url, setUrl] = useState("");
    const [token, setToken] = useState("");
    const [clientId, setClientId] = useState("");
    const [clientSecret, setClientSecret] = useState("");
    const [command, setCommand] = useState("");
    const [env, setEnv] = useState("");

    const save = () => {
        const [program = "", ...args] = splitWords(command);
        const input: NewMcpConnector =
            transport === "http"
                ? {
                      name: name.trim(),
                      config: { transport: "http", url: url.trim() },
                      token: token.trim() || undefined,
                      client: toClient(clientId, clientSecret),
                  }
                : {
                      name: name.trim(),
                      config: { transport: "stdio", command: program, args },
                      env: parseEnv(env),
                  };
        return act("addMcpConnector", input);
    };
    return (
        <Form
            title="Add MCP server"
            action="Connect"
            ready={
                name.trim() !== "" &&
                (transport === "http" ? url : command).trim() !== ""
            }
            onSave={save}
            onDone={onDone}
        >
            <Tabs value={transport} onValueChange={setTransport}>
                <TabsList>
                    <TabsTrigger value="http">Remote</TabsTrigger>
                    <TabsTrigger value="stdio">Local command</TabsTrigger>
                </TabsList>
            </Tabs>
            <TextField label="Name" value={name} onChange={setName} />
            {transport === "http" ? (
                <>
                    <TextField
                        label="Address"
                        placeholder="https://…/mcp"
                        value={url}
                        onChange={setUrl}
                    />
                    <TextField
                        label="Token (optional)"
                        type="password"
                        value={token}
                        onChange={setToken}
                    />
                    <TextField
                        label="Client ID (optional)"
                        value={clientId}
                        onChange={setClientId}
                    />
                    {clientId.trim() !== "" && (
                        <>
                            <TextField
                                label="Client secret (optional)"
                                type="password"
                                value={clientSecret}
                                onChange={setClientSecret}
                            />
                            <RedirectUrl />
                        </>
                    )}
                </>
            ) : (
                <>
                    <TextField
                        label="Command"
                        placeholder="npx -y some-mcp-server"
                        value={command}
                        onChange={setCommand}
                    />
                    <Field>
                        <FieldLabel htmlFor="mcp-env">Environment</FieldLabel>
                        <Textarea
                            id="mcp-env"
                            className="font-mono text-xs"
                            placeholder="API_KEY=…"
                            value={env}
                            onChange={(e) => setEnv(e.target.value)}
                        />
                    </Field>
                </>
            )}
        </Form>
    );
};

export const NEW_SCRIPT: LocalTool = {
    name: "",
    description: "",
    params: [],
    script: '#!/bin/sh\n# A parameter named "city" is the variable $city.\n',
    enabled: true,
    author: "user",
};

export const ScriptForm = ({
    initial,
    isNew,
    onDone,
}: {
    initial: LocalTool;
    isNew: boolean;
    onDone: () => void;
}) => {
    const [tool, setTool] = useState(initial);
    const update = (change: Partial<LocalTool>) =>
        setTool((current) => ({ ...current, ...change }));
    const toReview = !isNew && !initial.enabled;
    return (
        <Form
            title={isNew ? "New script" : initial.name}
            action={toReview ? "Save and turn on" : "Save"}
            ready={tool.name !== "" && tool.description.trim() !== ""}
            onSave={() =>
                act("saveLocalTool", {
                    ...tool,
                    params: tool.params.filter((p) => p.name),
                    enabled: true,
                })
            }
            onDone={onDone}
        >
            <TextField
                label="Name"
                placeholder="weather"
                disabled={!isNew}
                value={tool.name}
                onChange={(name) => update({ name })}
            />
            <TextField
                label="Description"
                value={tool.description}
                onChange={(description) => update({ description })}
            />
            <Field>
                <FieldLabel>Parameters</FieldLabel>
                {tool.params.map((param, i) => {
                    const change = (next: Partial<typeof param>) =>
                        update({
                            params: tool.params.map((p, j) =>
                                j === i ? { ...p, ...next } : p,
                            ),
                        });
                    return (
                        <div key={i} className="flex items-center gap-2">
                            <Input
                                aria-label="Parameter name"
                                placeholder="city"
                                className="w-32"
                                value={param.name}
                                onChange={(e) =>
                                    change({ name: e.target.value })
                                }
                            />
                            <Input
                                aria-label="Parameter description"
                                placeholder="Description"
                                value={param.description}
                                onChange={(e) =>
                                    change({ description: e.target.value })
                                }
                            />
                            <label className="flex shrink-0 items-center gap-1.5 text-xs">
                                <input
                                    type="checkbox"
                                    checked={param.required}
                                    onChange={(e) =>
                                        change({ required: e.target.checked })
                                    }
                                />
                                Required
                            </label>
                            <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                aria-label="Remove parameter"
                                onClick={() =>
                                    update({
                                        params: tool.params.filter(
                                            (_, j) => j !== i,
                                        ),
                                    })
                                }
                            >
                                <XIcon />
                            </Button>
                        </div>
                    );
                })}
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="self-start"
                    onClick={() =>
                        update({
                            params: [
                                ...tool.params,
                                { name: "", description: "", required: true },
                            ],
                        })
                    }
                >
                    <PlusIcon /> Add parameter
                </Button>
            </Field>
            <Field>
                <FieldLabel htmlFor="tool-script">Script</FieldLabel>
                <Textarea
                    id="tool-script"
                    className="h-56 font-mono text-xs"
                    value={tool.script}
                    onChange={(e) => update({ script: e.target.value })}
                />
            </Field>
        </Form>
    );
};
