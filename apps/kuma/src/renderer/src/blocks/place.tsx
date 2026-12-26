import { act, useApi } from "#/api";
import type { Deletion } from "#/blocks/confirm-delete";
import { ConfirmDelete } from "#/blocks/confirm-delete";
import { useNavigation } from "#/hooks/navigation";
import type { Account } from "#shared/types";
import { Button } from "@monsieurtis/ui/components/button";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from "@monsieurtis/ui/components/select";
import { cn } from "@monsieurtis/ui/lib/utils";
import { CloudIcon, LaptopIcon } from "lucide-react";
import { useState } from "react";
import { KeyRow } from "./keys";
import { QUIET } from "./profile-select";
import { Row, RowDelete, Rows, Section, Status } from "./rows";
import { RemoteSpending } from "./usage";

/** Next to what is on the server. */
export const RemoteMark = () => (
    <CloudIcon
        aria-label="Remote"
        className="size-3.5 shrink-0 text-muted-foreground"
    />
);

/** The environment a session runs in. */
export const PlaceSelect = ({
    remote,
    onChange,
    quiet = false,
}: {
    quiet?: boolean;
    remote: boolean;
    onChange: (remote: boolean) => void;
}) => {
    const { go } = useNavigation();
    const { data: state } = useApi("getState");
    if (!state) return null;
    const isSetUp = state.remote.status !== "none";
    return (
        <Select
            value={remote ? "remote" : "computer"}
            onValueChange={(value) => {
                if (value === "remote" && !isSetUp) go({ page: "settings" });
                else onChange(value === "remote");
            }}
        >
            <SelectTrigger
                size="sm"
                className={cn(quiet && QUIET)}
                aria-label="Environment"
            >
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectGroup>
                    <SelectLabel>Environment</SelectLabel>
                    <SelectItem value="computer">
                        <LaptopIcon /> This computer
                    </SelectItem>
                    <SelectItem value="remote">
                        <CloudIcon /> Remote
                        {!isSetUp && " (set up in Settings)"}
                    </SelectItem>
                </SelectGroup>
            </SelectContent>
        </Select>
    );
};

const STATES = {
    none: { tone: "off", label: "Not set up" },
    deploying: { tone: "busy", label: "Setting up" },
    connecting: { tone: "busy", label: "Connecting" },
    ready: { tone: "ready", label: "Ready" },
    error: { tone: "error", label: "Failed" },
} as const;

/** The keys go to the server by themselves. This has a sign-in of its own. */
const RemoteChatGpt = ({
    account: { status, error },
}: {
    account: Account;
}) => {
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    return (
        <>
            <Row
                name="ChatGPT"
                status={
                    status === "ready" ? (
                        <Status tone="ready">Ready</Status>
                    ) : status === "waiting" ? (
                        <Status tone="busy">Waiting for sign-in</Status>
                    ) : error ? (
                        <Status tone="error">{error}</Status>
                    ) : (
                        <Status tone="off">Not set up</Status>
                    )
                }
                detail="The server needs its own sign-in to your plan"
            >
                {status === "none" && (
                    <Button
                        size="sm"
                        variant="outline"
                        aria-label="Connect ChatGPT to Remote"
                        onClick={() => void act("connectRemoteChatGpt")}
                    >
                        Connect
                    </Button>
                )}
                {status === "waiting" && (
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void act("cancelRemoteChatGpt")}
                    >
                        Cancel
                    </Button>
                )}
                {status === "ready" && (
                    <RowDelete
                        label="Remove ChatGPT from Remote"
                        onClick={() =>
                            setDeletion({
                                title: "Remove ChatGPT from Remote?",
                                detail: "Remote sessions can't use its models until you connect it again.",
                                action: "Remove",
                                run: () => act("disconnectRemoteChatGpt"),
                            })
                        }
                    />
                )}
            </Row>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </>
    );
};

export const RemoteSection = () => {
    const { data: state } = useApi("getState");
    const [deletion, setDeletion] = useState<Deletion | null>(null);
    if (!state) return null;
    const { status, error, outdated } = state.remote;
    const { tone, label } = !outdated
        ? STATES[status]
        : status === "deploying"
          ? ({ tone: "busy", label: "Updating" } as const)
          : status === "ready"
            ? ({ tone: "attention", label: "Needs an update" } as const)
            : STATES[status];
    const busy = status === "deploying";
    return (
        <Section title="Remote">
            <Rows>
                <KeyRow name="modal" />
                <Row
                    name="Server"
                    status={<Status tone={tone}>{error ?? label}</Status>}
                    detail="Sessions that go on without this computer"
                >
                    {(status === "none" || status === "error" || outdated) && (
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => void act("deployRemote")}
                        >
                            {status === "none" ? "Set up" : "Update"}
                        </Button>
                    )}
                    {status !== "none" && !busy && (
                        <RowDelete
                            label="Delete the server"
                            onClick={() =>
                                setDeletion({
                                    title: "Delete the server, its sessions and their files?",
                                    run: () => act("deleteRemote"),
                                })
                            }
                        />
                    )}
                </Row>
                {status !== "none" &&
                    !outdated &&
                    state.accounts.chatgpt.status === "ready" && (
                        <RemoteChatGpt account={state.remote.chatgpt} />
                    )}
                {status !== "none" && !busy && <RemoteSpending />}
            </Rows>
            <ConfirmDelete
                deletion={deletion}
                onClose={() => setDeletion(null)}
            />
        </Section>
    );
};
