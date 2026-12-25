import { act, useApi } from "#/api";
import type { KeyName } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import { Dialog, DialogContent } from "@monsieurtis/ui/components/dialog";
import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import type { Deletion } from "./confirm-delete";
import { ConfirmDelete } from "./confirm-delete";
import { Form, TextField } from "./connector-forms";
import { Row, Rows, Section, Status } from "./rows";

interface Key {
    title: string;
    detail: string;
    /** Where the user makes one. */
    url: string;
    /** The first of the two fields, when there are two. */
    id: { label: string; placeholder: string } | null;
    secret: { label: string; placeholder?: string };
}

const KEYS: Record<KeyName, Key> = {
    openrouter: {
        title: "OpenRouter",
        detail: "Free models, without signing in above",
        url: "https://openrouter.ai/settings/keys",
        id: null,
        secret: { label: "API key", placeholder: "sk-or-…" },
    },
    modal: {
        title: "Modal",
        detail: "Puts Remote on your account",
        url: "https://modal.com/settings/tokens",
        id: { label: "Token ID", placeholder: "ak-…" },
        secret: { label: "Token secret", placeholder: "as-…" },
    },
    google: {
        title: "Google",
        detail: "Gmail, Drive and Calendar: a “Desktop app” client",
        url: "https://console.cloud.google.com/auth/overview/personal?apis=ws,wsmcp&clientType=desktop&isAgent=true",
        id: {
            label: "Client ID",
            placeholder: "….apps.googleusercontent.com",
        },
        secret: { label: "Client secret" },
    },
};

const NAMES = Object.keys(KEYS) as KeyName[];

const KeyForm = ({ name, onDone }: { name: KeyName; onDone: () => void }) => {
    const [id, setId] = useState("");
    const [secret, setSecret] = useState("");
    const key = KEYS[name];
    return (
        <Form
            title={`${key.title} key`}
            action="Save"
            ready={secret.trim() !== "" && (!key.id || id.trim() !== "")}
            onSave={() => act("saveKey", name, { id, secret })}
            onDone={onDone}
        >
            <Button
                type="button"
                variant="outline"
                className="self-start"
                onClick={() => void act("openExternal", key.url)}
            >
                <ExternalLinkIcon /> Create one at {key.title}
            </Button>
            {key.id && <TextField {...key.id} value={id} onChange={setId} />}
            <TextField
                {...key.secret}
                type="password"
                value={secret}
                onChange={setSecret}
            />
            <p className="text-xs text-muted-foreground">
                Kept encrypted on this computer. Kuma doesn’t show it again.
            </p>
        </Form>
    );
};

/** The user's own keys: Kuma comes with none. */
export const KeysSection = () => {
    const { data: state } = useApi("getState");
    const [editing, setEditing] = useState<KeyName | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    // Not there while an update of the app is only half loaded.
    if (!state?.keys) return null;
    const { keys } = state;
    return (
        <Section title="Keys">
            <Rows>
                {NAMES.map((name) => (
                    <Row
                        key={name}
                        name={KEYS[name].title}
                        detail={KEYS[name].detail}
                        status={
                            <Status tone={keys[name] ? "ready" : "off"}>
                                {keys[name] ? "Set" : "Not set"}
                            </Status>
                        }
                    >
                        <Button
                            size="sm"
                            variant="outline"
                            aria-label={`${keys[name] ? "Replace" : "Add"} the ${KEYS[name].title} key`}
                            onClick={() => setEditing(name)}
                        >
                            {keys[name] ? "Replace" : "Add"}
                        </Button>
                        {keys[name] && (
                            <Button
                                size="sm"
                                variant="destructive"
                                aria-label={`Remove the ${KEYS[name].title} key`}
                                onClick={() =>
                                    setDeletion({
                                        title: `Remove the ${KEYS[name].title} key from this computer?`,
                                        run: () => act("removeKey", name),
                                    })
                                }
                            >
                                Remove
                            </Button>
                        )}
                    </Row>
                ))}
            </Rows>
            <Dialog
                open={editing !== null}
                onOpenChange={(open) => !open && setEditing(null)}
            >
                <DialogContent aria-describedby={undefined}>
                    {editing && (
                        <KeyForm
                            key={editing}
                            name={editing}
                            onDone={() => setEditing(null)}
                        />
                    )}
                </DialogContent>
            </Dialog>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </Section>
    );
};
