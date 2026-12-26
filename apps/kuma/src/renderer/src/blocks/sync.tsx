import { act, useApi } from "#/api";
import type { SyncState } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import { Dialog, DialogContent } from "@monsieurtis/ui/components/dialog";
import { useState } from "react";
import { toast } from "sonner";
import type { Deletion } from "./confirm-delete";
import { ConfirmDelete } from "./confirm-delete";
import { Form, TextField } from "./connector-forms";
import { Row, Rows, Section, Status } from "./rows";

const KeyForm = ({ onDone }: { onDone: () => void }) => {
    const [key, setKey] = useState("");
    return (
        <Form
            title="Recovery key"
            action="Turn on"
            ready={key.trim() !== ""}
            onSave={() => act("turnOnSync", key)}
            onDone={onDone}
        >
            <p className="text-sm text-muted-foreground">
                Sessions of another computer are online. Copy the key there, in
                Settings.
            </p>
            <TextField
                label="Recovery key"
                type="password"
                value={key}
                onChange={setKey}
            />
        </Form>
    );
};

const statusOf = ({ status, error, keyKept }: SyncState) => {
    if (status === "off") return <Status tone="off">Off</Status>;
    if (status === "busy") return <Status tone="busy">Uploading</Status>;
    if (status === "error") return <Status tone="error">{error}</Status>;
    return keyKept ? (
        <Status tone="ready">Up to date</Status>
    ) : (
        <Status tone="attention">Copy your recovery key</Status>
    );
};

/** The copies of the sessions online. */
export const SyncSection = () => {
    const { data: state } = useApi("getState");
    const [asking, setAsking] = useState(false);
    const [waiting, setWaiting] = useState(false);
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    const sync = state?.sync;
    if (!sync) return null;
    if (!state.user)
        return (
            <Section title="Sessions">
                <Rows>
                    <Row
                        name="Upload"
                        detail="Encrypted copies online need a MonsieurTis account"
                    >
                        <Button size="sm" onClick={() => void act("signIn")}>
                            Sign in
                        </Button>
                    </Row>
                </Rows>
            </Section>
        );
    const isOn = sync.status !== "off";
    const during = async (work: () => Promise<unknown>) => {
        setWaiting(true);
        await work();
        setWaiting(false);
    };
    const turnOn = async () => {
        const result = await act("turnOnSync");
        if (result.ok && !result.value) setAsking(true);
    };
    const copyKey = async () => {
        const copied = await act("copyRecoveryKey");
        if (copied.ok)
            toast.success(
                "Copied. Keep it somewhere safe, like a password manager",
            );
    };
    return (
        <Section title="Sessions">
            <Rows>
                <Row
                    name="Upload"
                    status={statusOf(sync)}
                    detail="Encrypted here, once quiet for 10 minutes. After 30 days unused, only online"
                >
                    {isOn ? (
                        <>
                            {sync.status === "error" && (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => void act("syncNow")}
                                >
                                    Try again
                                </Button>
                            )}
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={waiting}
                                onClick={() =>
                                    void during(() => act("turnOffSync", false))
                                }
                            >
                                Turn off
                            </Button>
                        </>
                    ) : (
                        <Button
                            size="sm"
                            disabled={waiting}
                            onClick={() => void during(turnOn)}
                        >
                            Turn on
                        </Button>
                    )}
                </Row>
                {isOn && (
                    <Row
                        name="Recovery key"
                        detail="Opens your sessions on another computer. Kuma can’t replace it if you lose it"
                    >
                        <Button
                            size="sm"
                            variant={sync.keyKept ? "outline" : "default"}
                            onClick={() => void copyKey()}
                        >
                            Copy
                        </Button>
                    </Row>
                )}
                {isOn && (
                    <Row
                        name="Online copies"
                        detail="All come back to this computer first"
                    >
                        <Button
                            size="sm"
                            variant="destructive"
                            disabled={waiting}
                            onClick={() =>
                                setDeletion({
                                    title: "Delete the online copies of all your sessions?",
                                    detail: "Your other computers lose the conversations that they only had online.",
                                    run: () => act("turnOffSync", true),
                                })
                            }
                        >
                            Delete
                        </Button>
                    </Row>
                )}
            </Rows>
            <Dialog open={asking} onOpenChange={setAsking}>
                <DialogContent aria-describedby={undefined}>
                    <KeyForm onDone={() => setAsking(false)} />
                </DialogContent>
            </Dialog>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </Section>
    );
};
