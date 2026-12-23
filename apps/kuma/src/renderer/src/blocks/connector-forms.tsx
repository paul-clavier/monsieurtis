import { act } from "#/api";
import type { CatalogEntry, LocalTool, NewMcpConnector } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import {
    Field,
    FieldGroup,
    FieldLabel,
} from "@monsieurtis/ui/components/field";
import { Input } from "@monsieurtis/ui/components/input";
import { Tabs, TabsList, TabsTrigger } from "@monsieurtis/ui/components/tabs";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { PlusIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";

const Form = ({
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

const TextField = ({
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

export const AddMcpForm = ({
    initial,
    onDone,
}: {
    initial?: CatalogEntry;
    onDone: () => void;
}) => {
    const [transport, setTransport] = useState("http");
    const [name, setName] = useState(initial?.name ?? "");
    const [url, setUrl] = useState(initial?.url ?? "");
    const [token, setToken] = useState("");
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
            title={initial ? `Connect ${initial.name}` : "Add MCP server"}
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
                        label={initial ? "Token" : "Token (optional)"}
                        type="password"
                        value={token}
                        onChange={setToken}
                    />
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

export const AddCliForm = ({ onDone }: { onDone: () => void }) => {
    const [name, setName] = useState("");
    const [binary, setBinary] = useState("");
    const [credentials, setCredentials] = useState("");
    return (
        <Form
            title="Add CLI"
            action="Add"
            ready={name.trim() !== "" && binary.trim() !== ""}
            onSave={() =>
                act("addCliConnector", {
                    name: name.trim(),
                    binary: binary.trim(),
                    credentialPaths: credentials
                        .split("\n")
                        .map((line) => line.trim())
                        .filter(Boolean),
                })
            }
            onDone={onDone}
        >
            <TextField label="Name" value={name} onChange={setName} />
            <TextField
                label="Command"
                placeholder="terraform"
                value={binary}
                onChange={setBinary}
            />
            <Field>
                <FieldLabel htmlFor="cli-credentials">
                    Where its login is kept
                </FieldLabel>
                <Textarea
                    id="cli-credentials"
                    className="font-mono text-xs"
                    placeholder="~/.terraform.d"
                    value={credentials}
                    onChange={(e) => setCredentials(e.target.value)}
                />
            </Field>
        </Form>
    );
};

export const NEW_TOOL: LocalTool = {
    name: "",
    description: "",
    params: [],
    script: '#!/bin/sh\n# A parameter named "city" is the variable $city.\n',
    enabled: true,
    author: "user",
};

export const LocalToolForm = ({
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
            title={isNew ? "New tool" : initial.name}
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
