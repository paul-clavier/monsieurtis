import { act, useApi } from "#/api";
import type { KeyName } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import { Dialog, DialogContent } from "@monsieurtis/ui/components/dialog";
import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import type { Deletion } from "./confirm-delete";
import { ConfirmDelete } from "./confirm-delete";
import { Form, TextField } from "./connector-forms";
import { KeyGuide } from "./key-guide";
import { Row, RowDelete, Status } from "./rows";
import type { Fold } from "./usage";

interface Key {
    maker: string;
    /** The name of its row. */
    title: string;
    kind: "key" | "token" | "client";
    detail: string;
    /** Where the user makes one. */
    url: string;
    /** The first of the two fields, when there are two. */
    id: { label: string; placeholder: string } | null;
    secret: { label: string; placeholder?: string };
    /** What to know before giving it. */
    note?: string;
}

const KEYS: Record<KeyName, Key> = {
    openrouter: {
        maker: "OpenRouter",
        title: "OpenRouter",
        kind: "key",
        detail: "Free models",
        url: "https://openrouter.ai/settings/keys",
        id: null,
        secret: { label: "API key", placeholder: "sk-or-…" },
    },
    gemini: {
        maker: "Gemini",
        title: "Gemini",
        kind: "key",
        detail: "Gemini models, with the limits of your own key",
        url: "https://aistudio.google.com/apikey",
        id: null,
        secret: { label: "API key" },
        note: "On Google’s free tier, there are few requests a day, and Google may read what you send and use it to improve its products. In the EEA, Switzerland and the UK, Google’s terms may ask for a project with billing. With billing on, Google charges you for what Kuma uses.",
    },
    groq: {
        maker: "Groq",
        title: "Groq",
        kind: "key",
        detail: "Fast open models, with the limits of your own key",
        url: "https://console.groq.com/keys",
        id: null,
        secret: { label: "API key", placeholder: "gsk_…" },
        note: "Groq’s free plan allows few tokens a minute: enough for short sessions, not for long files or many tools. With a paid plan, Groq charges you for what Kuma uses.",
    },
    modal: {
        maker: "Modal",
        title: "Modal token",
        kind: "token",
        detail: "Puts the server on your account",
        url: "https://modal.com/settings/tokens",
        id: { label: "Token ID", placeholder: "ak-…" },
        secret: { label: "Token secret", placeholder: "as-…" },
    },
    google: {
        maker: "Google",
        title: "Google client",
        kind: "client",
        detail: "What Gmail, Drive and Calendar sign in with",
        url: "https://console.cloud.google.com/auth/overview/personal?apis=ws,wsmcp&clientType=desktop&isAgent=true",
        id: {
            label: "Client ID",
            placeholder: "….apps.googleusercontent.com",
        },
        secret: { label: "Client secret" },
    },
};

const KeyForm = ({ name, onDone }: { name: KeyName; onDone: () => void }) => {
    const [id, setId] = useState("");
    const [secret, setSecret] = useState("");
    const key = KEYS[name];
    return (
        <Form
            title={`${key.maker} ${key.kind}`}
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
                <ExternalLinkIcon /> Create one at {key.maker}
            </Button>
            <KeyGuide name={name} />
            {key.id && <TextField {...key.id} value={id} onChange={setId} />}
            <TextField
                {...key.secret}
                type="password"
                value={secret}
                onChange={setSecret}
            />
            {key.note && (
                <p className="text-xs text-muted-foreground">{key.note}</p>
            )}
            <p className="text-xs text-muted-foreground">
                Kept encrypted on this computer. Kuma doesn’t show it again.
            </p>
        </Form>
    );
};

/** Asks for a key, while there is a `name`. */
export const KeyDialog = ({
    name,
    onClose,
}: {
    name: KeyName | null;
    onClose: () => void;
}) => (
    <Dialog open={name !== null} onOpenChange={(open) => !open && onClose()}>
        <DialogContent
            aria-describedby={undefined}
            className="max-h-[90vh] overflow-y-auto"
        >
            {name && <KeyForm key={name} name={name} onDone={onClose} />}
        </DialogContent>
    </Dialog>
);

/** One of the user's own keys, next to what it is for. */
export const KeyRow = ({
    name,
    error,
    ...fold
}: Fold & {
    name: KeyName;
    /** Why it isn't there any more. */
    error?: string | null;
}) => {
    const { data: state } = useApi("getState");
    const [editing, setEditing] = useState(false);
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    // Not there while an update of the app is only half loaded.
    if (!state?.keys) return null;
    const isSet = state.keys[name];
    const { maker, title, kind, detail } = KEYS[name];
    return (
        <>
            <Row
                {...fold}
                name={title}
                detail={detail}
                status={
                    isSet ? (
                        <Status tone="ready">Ready</Status>
                    ) : error ? (
                        <Status tone="error">{error}</Status>
                    ) : (
                        <Status tone="off">Not set up</Status>
                    )
                }
            >
                {isSet ? (
                    <RowDelete
                        label={`Remove the ${maker} ${kind}`}
                        onClick={() =>
                            setDeletion({
                                title: `Remove the ${maker} ${kind} from this computer?`,
                                detail: "Kuma can't show it again: to use it later, you enter it again.",
                                action: "Remove",
                                run: () => act("removeKey", name),
                            })
                        }
                    />
                ) : (
                    <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Add the ${maker} ${kind}`}
                        onClick={() => setEditing(true)}
                    >
                        Add {kind}
                    </Button>
                )}
            </Row>
            <KeyDialog
                name={editing ? name : null}
                onClose={() => setEditing(false)}
            />
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </>
    );
};
