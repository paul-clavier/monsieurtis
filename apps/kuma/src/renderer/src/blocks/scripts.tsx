import { act, useApi } from "#/api";
import { useNavigation } from "#/hooks/navigation";
import type { LocalTool } from "#shared/types";
import { Dialog, DialogContent } from "@monsieurtis/ui/components/dialog";
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@monsieurtis/ui/components/empty";
import { Switch } from "@monsieurtis/ui/components/switch";
import { MessageSquareIcon, ScrollTextIcon } from "lucide-react";
import { useState } from "react";
import type { Deletion } from "./confirm-delete";
import { ConfirmDelete } from "./confirm-delete";
import { NEW_SCRIPT, ScriptForm } from "./connector-forms";
import { Mark, Row, RowAction, RowDelete, Rows, Status } from "./rows";

/** The scripts the user kept, from a session or written here. */
export const Scripts = ({
    adding,
    onAdded,
}: {
    /** The form for a new one is open. */
    adding: boolean;
    onAdded: () => void;
}) => {
    const { go } = useNavigation();
    const { data: scripts } = useApi("listLocalTools");
    const { data: sessions = [] } = useApi("listSessions");
    const [editing, setEditing] = useState<LocalTool | null>(null);
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    const close = () => {
        setEditing(null);
        onAdded();
    };
    const toReview = (script: LocalTool) =>
        script.author === "agent" && !script.enabled;

    return (
        <>
            {scripts?.length === 0 && (
                <Empty>
                    <EmptyHeader>
                        <EmptyMedia variant="icon">
                            <ScrollTextIcon />
                        </EmptyMedia>
                        <EmptyTitle>No scripts yet</EmptyTitle>
                        <EmptyDescription>
                            When a session wrote a script you want to use again,
                            ask Kuma to keep it.
                        </EmptyDescription>
                    </EmptyHeader>
                </Empty>
            )}
            <Rows>
                {scripts?.map((script) => (
                    <Row
                        key={script.name}
                        icon={<Mark name={script.name} icon={ScrollTextIcon} />}
                        name={script.name}
                        status={
                            toReview(script) && (
                                <Status tone="attention">To review</Status>
                            )
                        }
                        detail={script.description}
                        onOpen={() => setEditing(script)}
                    >
                        {sessions.some((s) => s.id === script.sessionId) && (
                            <RowAction
                                label={`Open the session of ${script.name}`}
                                icon={MessageSquareIcon}
                                onClick={() =>
                                    go({
                                        page: "session",
                                        id: script.sessionId!,
                                    })
                                }
                            />
                        )}
                        <Switch
                            className="mx-2"
                            aria-label={`${script.name} on`}
                            checked={script.enabled}
                            onCheckedChange={(enabled) =>
                                // Turning it on means having read it.
                                enabled && toReview(script)
                                    ? setEditing(script)
                                    : void act("saveLocalTool", {
                                          ...script,
                                          enabled,
                                      })
                            }
                        />
                        <RowDelete
                            label={`Delete ${script.name}`}
                            onClick={() =>
                                setDeletion({
                                    title: `Delete "${script.name}"?`,
                                    run: () =>
                                        act("deleteLocalTool", script.name),
                                })
                            }
                        />
                    </Row>
                ))}
            </Rows>
            {scripts && scripts.length > 0 && (
                <code className="selectable text-xs text-muted-foreground">
                    ~/.kuma/bin/kuma run &lt;script&gt;
                </code>
            )}
            <Dialog
                open={adding || editing !== null}
                onOpenChange={(open) => !open && close()}
            >
                <DialogContent
                    aria-describedby={undefined}
                    className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
                >
                    {(adding || editing) && (
                        <ScriptForm
                            initial={editing ?? NEW_SCRIPT}
                            isNew={!editing}
                            onDone={close}
                        />
                    )}
                </DialogContent>
            </Dialog>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </>
    );
};
