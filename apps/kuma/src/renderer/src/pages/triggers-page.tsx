import { act, useApi } from "#/api";
import { SignInRow } from "#/blocks/account";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { FolderField } from "#/blocks/folder-field";
import { PlaceSelect, RemoteMark } from "#/blocks/place";
import { ProfileSelect } from "#/blocks/profile-select";
import {
    AddButton,
    Row,
    RowAction,
    RowDelete,
    Rows,
    Section,
    Status,
} from "#/blocks/rows";
import { ScheduleField } from "#/blocks/schedule-field";
import { useNavigation } from "#/hooks/navigation";
import { Page } from "#/layouts/page";
import { dateTime, describeCron } from "#/utils/format";
import { copyAddress, inputOf } from "#/utils/triggers";
import { DEFAULT_PROFILE } from "#shared/mentions";
import { nextTime } from "#shared/schedule";
import type { Trigger, TriggerInput } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Dialog,
    DialogContent,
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
import { Switch } from "@monsieurtis/ui/components/switch";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import { CopyIcon, PencilIcon, PlayIcon } from "lucide-react";
import { useState } from "react";

/** Remotely when it can be: it then runs with this computer off. */
const newTrigger = (kind: Trigger["kind"], remote: boolean): TriggerInput => ({
    kind,
    name: "",
    prompt: "",
    folder: null,
    profileId: DEFAULT_PROFILE,
    enabled: true,
    remote,
    cron: kind === "routine" ? "0 9 * * *" : null,
});

/** `id`: the one to edit. */
export const TriggersPage = ({ id }: { id?: string }) => {
    const { go } = useNavigation();
    const { data: triggers } = useApi("listTriggers");
    const { data: state } = useApi("getState");
    const [chosen, setChosen] = useState<TriggerInput | null>(null);
    const linked = triggers?.find((t) => t.id === id);
    const editing = chosen ?? (linked ? inputOf(linked) : null);
    const done = () => {
        setChosen(null);
        if (id) go({ page: "triggers" });
    };
    const [deletion, setDeletion] = useState<Deletion | null>(null);

    const run = async (trigger: Trigger) => {
        const started = await act("runTrigger", trigger.id);
        if (started.ok) go({ page: "session", id: started.value });
    };
    const signedIn = state !== undefined && state.user !== null;
    const hasServer = state !== undefined && state.remote.status !== "none";

    const section = (title: string, kind: Trigger["kind"]) => (
        <Section
            title={title}
            action={
                signedIn &&
                (kind === "routine" || hasServer) && (
                    <AddButton
                        onClick={() => setChosen(newTrigger(kind, hasServer))}
                    >
                        New {kind}
                    </AddButton>
                )
            }
        >
            {signedIn &&
                kind === "routine" &&
                state.remote.clockError &&
                triggers?.some((t) => t.kind === kind && t.remote) && (
                    <Rows>
                        <Row
                            name="Remote routines don't run for now"
                            detail={`Their clock at kuma.monsieurtis.com: ${state.remote.clockError.toLowerCase()}. Kuma goes on trying`}
                        />
                    </Rows>
                )}
            {signedIn && kind === "webhook" && state.remote.outdated && (
                <Rows>
                    <Row
                        name={
                            state.remote.status === "deploying"
                                ? "Remote is being updated"
                                : "Remote needs an update"
                        }
                        detail="Webhooks and remote routines work again then"
                    >
                        <Button
                            size="sm"
                            onClick={() => go({ page: "settings" })}
                        >
                            Open Settings
                        </Button>
                    </Row>
                </Rows>
            )}
            {signedIn && kind === "webhook" && !hasServer && (
                <Rows>
                    <Row
                        name="Webhooks run remotely"
                        detail="They answer with this computer off"
                    >
                        <Button
                            size="sm"
                            onClick={() => go({ page: "settings" })}
                        >
                            Set up Remote
                        </Button>
                    </Row>
                </Rows>
            )}
            <Rows
                empty={
                    triggers && signedIn && (kind === "routine" || hasServer)
                        ? `No ${kind}s yet`
                        : undefined
                }
            >
                {triggers
                    ?.filter((t) => t.kind === kind)
                    .map((trigger) => (
                        <Row
                            key={trigger.id}
                            name={trigger.name}
                            status={
                                <>
                                    {trigger.remote && kind === "routine" && (
                                        <RemoteMark />
                                    )}
                                    {!trigger.enabled && (
                                        <Status tone="off">Off</Status>
                                    )}
                                </>
                            }
                            detail={
                                <>
                                    {trigger.cron
                                        ? describeCron(trigger.cron)
                                        : trigger.lastRunAt
                                          ? `Last call ${dateTime(trigger.lastRunAt)}`
                                          : "Not called yet"}
                                    {trigger.nextRunAt &&
                                        `, next ${dateTime(trigger.nextRunAt)}`}
                                </>
                            }
                            onOpen={
                                signedIn
                                    ? () => setChosen(inputOf(trigger))
                                    : undefined
                            }
                        >
                            {trigger.url && (
                                <RowAction
                                    label="Copy address"
                                    icon={CopyIcon}
                                    onClick={() =>
                                        void copyAddress(trigger.url!)
                                    }
                                />
                            )}
                            {signedIn && (
                                <>
                                    <RowAction
                                        label="Run now"
                                        icon={PlayIcon}
                                        onClick={() => void run(trigger)}
                                    />
                                    <RowAction
                                        label="Edit"
                                        icon={PencilIcon}
                                        onClick={() =>
                                            setChosen(inputOf(trigger))
                                        }
                                    />
                                    <Switch
                                        className="mx-2"
                                        aria-label={`${trigger.name} on`}
                                        checked={trigger.enabled}
                                        onCheckedChange={(enabled) =>
                                            void act("saveTrigger", {
                                                ...inputOf(trigger),
                                                enabled,
                                            })
                                        }
                                    />
                                </>
                            )}
                            <RowDelete
                                label="Delete"
                                onClick={() =>
                                    setDeletion({
                                        title: `Delete "${trigger.name}"?`,
                                        detail: "Its sessions are kept.",
                                        run: () =>
                                            act("deleteTrigger", trigger.id),
                                    })
                                }
                            />
                        </Row>
                    ))}
            </Rows>
        </Section>
    );

    return (
        <Page title="Triggers">
            {state && !signedIn && <SignInRow name="Sign in to MonsieurTis" />}
            {section("Routines", "routine")}
            {section("Webhooks", "webhook")}
            <Dialog
                open={editing !== null}
                onOpenChange={(open) => !open && done()}
            >
                <DialogContent
                    aria-describedby={undefined}
                    className="sm:max-w-xl"
                >
                    {editing && (
                        <TriggerForm
                            initial={editing}
                            url={
                                triggers?.find((t) => t.id === editing.id)
                                    ?.url ?? null
                            }
                            onDone={done}
                            onCreated={(created) =>
                                setChosen({ ...created, remote: true })
                            }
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

const TriggerForm = ({
    initial,
    url,
    onDone,
    onCreated,
}: {
    initial: TriggerInput;
    /** A webhook's address, once it has one. */
    url: string | null;
    onDone: () => void;
    /** A webhook stays open: its address is what comes next. */
    onCreated: (input: TriggerInput) => void;
}) => {
    const [input, setInput] = useState(initial);
    const update = (change: Partial<TriggerInput>) =>
        setInput((current) => ({ ...current, ...change }));
    const save = async () => {
        const saved = await act("saveTrigger", input);
        if (!saved.ok) return;
        if (input.id || input.kind === "routine") return onDone();
        const created = { ...input, id: saved.value };
        setInput(created);
        onCreated(created);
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
                <DialogTitle>{initial.name || `New ${input.kind}`}</DialogTitle>
            </DialogHeader>
            <FieldGroup>
                <Field>
                    <FieldLabel htmlFor="trigger-name">Name</FieldLabel>
                    <Input
                        id="trigger-name"
                        value={input.name}
                        onChange={(e) => update({ name: e.target.value })}
                    />
                </Field>
                {url && (
                    <Field>
                        <FieldLabel htmlFor="trigger-url">Address</FieldLabel>
                        <div className="flex gap-2">
                            <Input
                                id="trigger-url"
                                readOnly
                                className="font-mono text-xs"
                                value={url}
                                onFocus={(e) => e.target.select()}
                            />
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => void copyAddress(url)}
                            >
                                <CopyIcon /> Copy
                            </Button>
                        </div>
                        <FieldDescription>
                            Call it with POST. Whoever has it can start this
                            webhook.
                        </FieldDescription>
                    </Field>
                )}
                {input.kind === "routine" && (
                    <Field>
                        <FieldLabel>Schedule</FieldLabel>
                        <ScheduleField
                            cron={input.cron ?? "0 9 * * *"}
                            onChange={(cron) => update({ cron })}
                        />
                    </Field>
                )}
                <Field>
                    <FieldLabel htmlFor="trigger-prompt">Prompt</FieldLabel>
                    <Textarea
                        id="trigger-prompt"
                        className="max-h-80 min-h-32"
                        value={input.prompt}
                        onChange={(e) => update({ prompt: e.target.value })}
                    />
                    {input.kind === "webhook" && (
                        <FieldDescription>
                            The agent gets what was sent after it.
                        </FieldDescription>
                    )}
                </Field>
                <div className="flex flex-wrap gap-2">
                    {!initial.id && input.kind === "routine" && (
                        <PlaceSelect
                            remote={input.remote ?? false}
                            onChange={(remote) =>
                                update({ remote, folder: null })
                            }
                        />
                    )}
                    {!input.remote && input.kind === "routine" && (
                        <FolderField
                            folder={input.folder}
                            onChange={(folder) => update({ folder })}
                        />
                    )}
                    <ProfileSelect
                        value={input.profileId}
                        onChange={(profileId) => update({ profileId })}
                    />
                </div>
            </FieldGroup>
            <DialogFooter>
                <Button type="button" variant="outline" onClick={onDone}>
                    Cancel
                </Button>
                <Button
                    type="submit"
                    disabled={
                        !input.name.trim() ||
                        !input.prompt.trim() ||
                        (input.kind === "routine" &&
                            !nextTime(input.cron ?? ""))
                    }
                >
                    {initial.id ? "Save" : "Create"}
                </Button>
            </DialogFooter>
        </form>
    );
};
