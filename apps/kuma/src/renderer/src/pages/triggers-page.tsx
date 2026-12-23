import { act, useApi } from "#/api";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { FolderField } from "#/blocks/folder-field";
import { ProfileSelect } from "#/blocks/profile-select";
import { ScheduleField } from "#/blocks/schedule-field";
import { useNavigation } from "#/hooks/navigation";
import { Page } from "#/layouts/page";
import { dateTime, describeCron } from "#/utils/format";
import type { Trigger, TriggerInput } from "#shared/types";
import { Alert, AlertDescription } from "@monsieurtis/ui/components/alert";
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
    FieldGroup,
    FieldLabel,
} from "@monsieurtis/ui/components/field";
import { Input } from "@monsieurtis/ui/components/input";
import {
    Item,
    ItemActions,
    ItemContent,
    ItemDescription,
    ItemGroup,
    ItemTitle,
} from "@monsieurtis/ui/components/item";
import { Switch } from "@monsieurtis/ui/components/switch";
import { Textarea } from "@monsieurtis/ui/components/textarea";
import {
    CopyIcon,
    PencilIcon,
    PlayIcon,
    PlusIcon,
    Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const newTrigger = (kind: Trigger["kind"]): TriggerInput => ({
    kind,
    name: "",
    prompt: "",
    folder: null,
    profileId: "default",
    enabled: true,
    cron: kind === "routine" ? "0 9 * * *" : null,
});

const inputOf = (trigger: Trigger): TriggerInput => ({
    id: trigger.id,
    kind: trigger.kind,
    name: trigger.name,
    prompt: trigger.prompt,
    folder: trigger.folder,
    profileId: trigger.profileId,
    enabled: trigger.enabled,
    cron: trigger.cron,
});

export const TriggersPage = () => {
    const { go } = useNavigation();
    const { data: triggers = [] } = useApi("listTriggers");
    const { data: state } = useApi("getState");
    const [editing, setEditing] = useState<TriggerInput | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);

    const run = async (id: string) => {
        const started = await act("runTrigger", id);
        if (started.ok) go({ page: "session", id: started.value });
    };
    const copy = async (url: string) => {
        await navigator.clipboard.writeText(url);
        toast.success("Address copied");
    };

    const section = (title: string, kind: Trigger["kind"]) => (
        <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
                <h2 className="font-medium">{title}</h2>
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setEditing(newTrigger(kind))}
                >
                    <PlusIcon /> New {kind}
                </Button>
            </div>
            {kind === "webhook" && state?.webhookError && (
                <Alert variant="destructive">
                    <AlertDescription>{state.webhookError}</AlertDescription>
                </Alert>
            )}
            <ItemGroup className="gap-2">
                {triggers
                    .filter((t) => t.kind === kind)
                    .map((trigger) => (
                        <Item key={trigger.id} variant="outline" size="sm">
                            <ItemContent className="min-w-0">
                                <ItemTitle>{trigger.name}</ItemTitle>
                                <ItemDescription className="truncate">
                                    {trigger.cron
                                        ? describeCron(trigger.cron)
                                        : trigger.url}
                                    {trigger.nextRunAt &&
                                        `, next ${dateTime(trigger.nextRunAt)}`}
                                </ItemDescription>
                            </ItemContent>
                            <ItemActions>
                                <Switch
                                    aria-label={`${trigger.name} on`}
                                    checked={trigger.enabled}
                                    onCheckedChange={(enabled) =>
                                        void act("saveTrigger", {
                                            ...inputOf(trigger),
                                            enabled,
                                        })
                                    }
                                />
                                {trigger.url && (
                                    <Button
                                        size="icon-sm"
                                        variant="ghost"
                                        aria-label="Copy address"
                                        onClick={() => void copy(trigger.url!)}
                                    >
                                        <CopyIcon />
                                    </Button>
                                )}
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label="Run now"
                                    onClick={() => void run(trigger.id)}
                                >
                                    <PlayIcon />
                                </Button>
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label="Edit"
                                    onClick={() => setEditing(inputOf(trigger))}
                                >
                                    <PencilIcon />
                                </Button>
                                <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    className="text-destructive"
                                    aria-label="Delete"
                                    onClick={() =>
                                        setDeletion({
                                            title: `Delete "${trigger.name}"?`,
                                            detail: "Its sessions are kept.",
                                            run: () =>
                                                act(
                                                    "deleteTrigger",
                                                    trigger.id,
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
        </section>
    );

    return (
        <Page title="Triggers">
            {section("Routines", "routine")}
            {section("Webhooks", "webhook")}
            <Dialog
                open={editing !== null}
                onOpenChange={(open) => !open && setEditing(null)}
            >
                <DialogContent
                    aria-describedby={undefined}
                    className="sm:max-w-xl"
                >
                    {editing && (
                        <TriggerForm
                            initial={editing}
                            onDone={() => setEditing(null)}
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
    onDone,
}: {
    initial: TriggerInput;
    onDone: () => void;
}) => {
    const [input, setInput] = useState(initial);
    const update = (change: Partial<TriggerInput>) =>
        setInput((current) => ({ ...current, ...change }));
    const save = async () => {
        if ((await act("saveTrigger", input)).ok) onDone();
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
                    <FieldLabel htmlFor="trigger-prompt">Message</FieldLabel>
                    <Textarea
                        id="trigger-prompt"
                        className="max-h-80 min-h-32"
                        value={input.prompt}
                        onChange={(e) => update({ prompt: e.target.value })}
                    />
                </Field>
                <div className="flex flex-wrap gap-2">
                    <FolderField
                        folder={input.folder}
                        onChange={(folder) => update({ folder })}
                    />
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
                    disabled={!input.name.trim() || !input.prompt.trim()}
                >
                    {initial.id ? "Save" : "Create"}
                </Button>
            </DialogFooter>
        </form>
    );
};
