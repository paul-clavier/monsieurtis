/** Setting up what sessions may reach: accounts, clusters and CLIs' keys. */
import { act, invoke } from "#/api";
import type { KubeContext } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@monsieurtis/ui/components/dialog";
import {
    Field,
    FieldError,
    FieldLabel,
} from "@monsieurtis/ui/components/field";
import { Input } from "@monsieurtis/ui/components/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";
import { Spinner } from "@monsieurtis/ui/components/spinner";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { ExternalLinkIcon, PlusIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { toast } from "sonner";
import { CopyField, Form, TextField } from "./connector-forms";

export interface CliPreset {
    name: string;
    binary: string;
    description: string;
    variables: string[];
}

export const CLI_PRESETS: CliPreset[] = [
    {
        name: "AWS",
        binary: "aws",
        description: "Amazon Web Services",
        variables: [
            "AWS_ACCESS_KEY_ID",
            "AWS_SECRET_ACCESS_KEY",
            "AWS_DEFAULT_REGION",
        ],
    },
    {
        name: "Scaleway",
        binary: "scw",
        description: "Scaleway projects",
        variables: [
            "SCW_ACCESS_KEY",
            "SCW_SECRET_KEY",
            "SCW_DEFAULT_ORGANIZATION_ID",
            "SCW_DEFAULT_PROJECT_ID",
        ],
    },
    {
        name: "1Password",
        binary: "op",
        description: "Vaults and items",
        variables: ["OP_SERVICE_ACCOUNT_TOKEN"],
    },
];

export const GithubForm = ({ onDone }: { onDone: () => void }) => {
    const [code, setCode] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    const done = useEffectEvent(onDone);
    useEffect(() => {
        let closed = false;
        const isClosed = () => closed;
        const signIn = async () => {
            try {
                const next = await invoke("startGithubSignIn");
                if (isClosed()) return;
                setCode(next);
                await invoke("finishGithubSignIn");
                if (!isClosed()) done();
            } catch (failure) {
                if (!isClosed()) setError((failure as Error).message);
            }
        };
        void signIn();
        return () => {
            closed = true;
            void invoke("cancelGithubSignIn");
        };
    }, [attempt]);

    return (
        <div className="flex min-w-0 flex-col gap-5">
            <DialogHeader>
                <DialogTitle>Connect GitHub</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
                This adds the account you are signed in to on github.com. To add
                another one, switch accounts there first.
            </p>
            {error ? (
                <FieldError>{error}</FieldError>
            ) : (
                <Field>
                    <FieldLabel htmlFor="github-code">One-time code</FieldLabel>
                    {code ? (
                        <CopyField id="github-code" value={code} large />
                    ) : (
                        <div
                            role="status"
                            className="flex items-center gap-2 text-sm text-muted-foreground"
                        >
                            <Spinner /> Getting a code. The first time takes a
                            little longer.
                        </div>
                    )}
                </Field>
            )}
            {code && !error && (
                <div
                    role="status"
                    className="flex items-center gap-2 text-sm text-muted-foreground"
                >
                    <Spinner /> Waiting for GitHub
                </div>
            )}
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onDone}>
                    Cancel
                </Button>
                {error ? (
                    <Button
                        type="button"
                        onClick={() => {
                            setError(null);
                            setCode(null);
                            setAttempt(attempt + 1);
                        }}
                    >
                        Try again
                    </Button>
                ) : (
                    <Button
                        type="button"
                        disabled={!code}
                        onClick={() => {
                            void navigator.clipboard.writeText(code ?? "");
                            toast.success("Code copied");
                            void act(
                                "openExternal",
                                "https://github.com/login/device",
                            );
                        }}
                    >
                        <ExternalLinkIcon /> Copy code and open GitHub
                    </Button>
                )}
            </DialogFooter>
        </div>
    );
};

export const KubernetesForm = ({ onDone }: { onDone: () => void }) => {
    const [kubeconfig, setKubeconfig] = useState("");
    const [contexts, setContexts] = useState<KubeContext[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [chosen, setChosen] = useState("");
    const [name, setName] = useState("");
    const [token, setToken] = useState("");
    const context = contexts.find((c) => c.name === chosen);

    // Read again once the user stops typing.
    useEffect(() => {
        let current = true;
        const read = async () => {
            try {
                const found = await invoke("listKubeContexts", kubeconfig);
                if (!current) return;
                setContexts(found);
                setChosen(found[0]?.name ?? "");
                setError(null);
            } catch (failure) {
                if (!current) return;
                setContexts([]);
                setError((failure as Error).message);
            }
        };
        const timer = setTimeout(() => {
            if (kubeconfig.trim()) void read();
            else {
                setContexts([]);
                setError(null);
            }
        }, 300);
        return () => {
            current = false;
            clearTimeout(timer);
        };
    }, [kubeconfig]);

    return (
        <Form
            title="Connect a Kubernetes cluster"
            action="Connect"
            ready={
                context !== undefined &&
                (!context.needsToken || token.trim() !== "")
            }
            onSave={() =>
                act("addKubernetesConnector", {
                    name: name.trim() || chosen,
                    kubeconfig,
                    context: chosen,
                    token: context?.needsToken ? token.trim() : undefined,
                })
            }
            onDone={onDone}
        >
            <Field>
                <div className="flex items-center justify-between">
                    <FieldLabel htmlFor="kubeconfig">Kubeconfig</FieldLabel>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                            const picked = await act("pickKubeconfig");
                            if (picked.ok && picked.value)
                                setKubeconfig(picked.value);
                        }}
                    >
                        Choose file
                    </Button>
                </div>
                <Textarea
                    id="kubeconfig"
                    className="h-32 font-mono text-xs"
                    spellCheck={false}
                    placeholder="apiVersion: v1"
                    value={kubeconfig}
                    onChange={(e) => setKubeconfig(e.target.value)}
                />
                {error && <FieldError>{error}</FieldError>}
            </Field>
            {context && (
                <>
                    <Field>
                        <FieldLabel htmlFor="kube-context">Context</FieldLabel>
                        <Select value={chosen} onValueChange={setChosen}>
                            <SelectTrigger id="kube-context">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {contexts.map((c) => (
                                    <SelectItem key={c.name} value={c.name}>
                                        {c.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </Field>
                    <TextField
                        label="Name"
                        placeholder={chosen}
                        value={name}
                        onChange={setName}
                    />
                    {context.needsToken && (
                        <TextField
                            label="Token"
                            type="password"
                            value={token}
                            onChange={setToken}
                        />
                    )}
                </>
            )}
        </Form>
    );
};

export const CliForm = ({
    preset,
    onDone,
}: {
    preset?: CliPreset;
    onDone: () => void;
}) => {
    const [name, setName] = useState(preset?.name ?? "");
    const [binary, setBinary] = useState(preset?.binary ?? "");
    const [variables, setVariables] = useState(
        (preset?.variables ?? [""]).map((key) => ({ key, value: "" })),
    );
    const change = (at: number, next: Partial<(typeof variables)[number]>) =>
        setVariables(
            variables.map((v, i) => (i === at ? { ...v, ...next } : v)),
        );
    return (
        <Form
            title={preset ? `Connect ${preset.name}` : "Add CLI"}
            action={preset ? "Connect" : "Add"}
            ready={name.trim() !== "" && binary.trim() !== ""}
            onSave={() =>
                act("addCliConnector", {
                    name: name.trim(),
                    binary: binary.trim(),
                    env: Object.fromEntries(
                        variables
                            .filter((v) => v.key.trim() && v.value)
                            .map((v) => [v.key.trim(), v.value.trim()]),
                    ),
                })
            }
            onDone={onDone}
        >
            <TextField label="Name" value={name} onChange={setName} />
            {!preset && (
                <TextField
                    label="Command"
                    placeholder="terraform"
                    value={binary}
                    onChange={setBinary}
                />
            )}
            <Field>
                <FieldLabel>Keys</FieldLabel>
                {variables.map((variable, i) => (
                    <div key={i} className="flex items-center gap-2">
                        <Input
                            aria-label="Variable"
                            placeholder="API_KEY"
                            className="font-mono text-xs"
                            value={variable.key}
                            onChange={(e) => change(i, { key: e.target.value })}
                        />
                        <Input
                            aria-label={`Value of ${variable.key || "the variable"}`}
                            type="password"
                            autoComplete="off"
                            value={variable.value}
                            onChange={(e) =>
                                change(i, { value: e.target.value })
                            }
                        />
                        <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label="Remove key"
                            onClick={() =>
                                setVariables(
                                    variables.filter((_, j) => j !== i),
                                )
                            }
                        >
                            <XIcon />
                        </Button>
                    </div>
                ))}
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="self-start"
                    onClick={() =>
                        setVariables([...variables, { key: "", value: "" }])
                    }
                >
                    <PlusIcon /> Add key
                </Button>
            </Field>
        </Form>
    );
};
