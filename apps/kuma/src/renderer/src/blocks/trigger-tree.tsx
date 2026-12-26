import { act, useApi } from "#/api";
import { useNavigation } from "#/hooks/navigation";
import { useStoredFlag } from "#/hooks/use-stored-flag";
import { copyAddress, inputOf } from "#/utils/triggers";
import type { Session, Trigger } from "#shared/types";
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuTrigger,
} from "@monsieurtis/ui/components/context-menu";
import {
    SidebarMenuButton,
    SidebarMenuItem,
} from "@monsieurtis/ui/components/sidebar";
import { cn } from "@monsieurtis/ui/lib/utils";
import { CalendarClockIcon, ChevronRightIcon, WebhookIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { SessionState } from "./session-state";

const KINDS = {
    routine: { label: "Routines", icon: CalendarClockIcon },
    webhook: { label: "Webhooks", icon: WebhookIcon },
};
/** One that runs every few minutes would fill the list. */
const SHOWN = 10;

export const indent = (depth: number) => ({
    paddingLeft: `${0.5 + depth * 0.75}rem`,
});

type SessionLine = (session: Session, depth: number) => ReactNode;

/** The routines or the webhooks, each with the sessions it started. */
export const TriggerKind = ({
    kind,
    sessions,
    row,
}: {
    kind: Trigger["kind"];
    /** Those that the user put in no group of their own. */
    sessions: Session[];
    row: SessionLine;
}) => {
    const { data: triggers = [] } = useApi("listTriggers");
    const [open, setOpen] = useStoredFlag(`open-${kind}s`, true);
    const own = triggers.filter((t) => t.kind === kind);
    // Of one that was deleted.
    const others = sessions.filter(
        (s) => !own.some((t) => t.id === s.triggerId),
    );
    if (own.length + others.length === 0) return null;
    const { label, icon: Icon } = KINDS[kind];
    return (
        <>
            <SidebarMenuItem>
                <SidebarMenuButton
                    style={indent(0)}
                    aria-expanded={open}
                    className="h-7 text-muted-foreground"
                    onClick={() => setOpen(!open)}
                >
                    <Icon />
                    <span className="flex-1">{label}</span>
                    {!open && <Neediest sessions={sessions} />}
                    <ChevronRightIcon
                        className={cn(
                            "transition-transform",
                            open && "rotate-90",
                        )}
                    />
                </SidebarMenuButton>
            </SidebarMenuItem>
            {open && (
                <>
                    {own.map((trigger) => (
                        <TriggerGroup
                            key={trigger.id}
                            trigger={trigger}
                            sessions={sessions.filter(
                                (s) => s.triggerId === trigger.id,
                            )}
                            row={row}
                        />
                    ))}
                    {others.map((s) => row(s, 1))}
                </>
            )}
        </>
    );
};

const TriggerGroup = ({
    trigger,
    sessions,
    row,
}: {
    trigger: Trigger;
    sessions: Session[];
    row: SessionLine;
}) => {
    const { go } = useNavigation();
    const [open, setOpen] = useStoredFlag(`open-trigger-${trigger.id}`, false);
    const [all, setAll] = useState(false);
    const run = async () => {
        const started = await act("runTrigger", trigger.id);
        if (started.ok) go({ page: "session", id: started.value });
    };
    const shown = all ? sessions : sessions.slice(0, SHOWN);
    return (
        <>
            <SidebarMenuItem>
                <ContextMenu>
                    <ContextMenuTrigger asChild>
                        <SidebarMenuButton
                            style={indent(1)}
                            aria-expanded={open}
                            className="h-7 text-muted-foreground"
                            onClick={() => setOpen(!open)}
                        >
                            <ChevronRightIcon
                                className={cn(
                                    "transition-transform",
                                    open && "rotate-90",
                                )}
                            />
                            <span className="flex-1 truncate">
                                {trigger.name}
                            </span>
                            {!open && <Neediest sessions={sessions} />}
                            {!trigger.enabled && (
                                <span className="text-xs">Off</span>
                            )}
                        </SidebarMenuButton>
                    </ContextMenuTrigger>
                    <ContextMenuContent>
                        <ContextMenuItem onSelect={() => void run()}>
                            Run now
                        </ContextMenuItem>
                        <ContextMenuItem
                            onSelect={() =>
                                void act("saveTrigger", {
                                    ...inputOf(trigger),
                                    enabled: !trigger.enabled,
                                })
                            }
                        >
                            {trigger.enabled ? "Turn off" : "Turn on"}
                        </ContextMenuItem>
                        {trigger.url && (
                            <ContextMenuItem
                                onSelect={() => void copyAddress(trigger.url!)}
                            >
                                Copy address
                            </ContextMenuItem>
                        )}
                        <ContextMenuSeparator />
                        <ContextMenuItem
                            onSelect={() =>
                                go({ page: "triggers", id: trigger.id })
                            }
                        >
                            Edit
                        </ContextMenuItem>
                    </ContextMenuContent>
                </ContextMenu>
            </SidebarMenuItem>
            {open && (
                <>
                    {shown.map((s) => row(s, 2))}
                    {sessions.length === 0 && (
                        <li
                            style={indent(3)}
                            className="flex h-7 items-center text-xs text-muted-foreground"
                        >
                            No sessions yet
                        </li>
                    )}
                    {sessions.length > shown.length && (
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                style={indent(3)}
                                className="h-7 text-xs text-muted-foreground"
                                onClick={() => setAll(true)}
                            >
                                {sessions.length - shown.length} older
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    )}
                </>
            )}
        </>
    );
};

/** What a closed group would hide: a question, a failure, something new. */
const Neediest = ({ sessions }: { sessions: Session[] }) => {
    const session =
        sessions.find((s) => s.status === "waiting") ??
        sessions.find((s) => s.status === "error" && s.unread) ??
        sessions.find((s) => s.status === "running") ??
        sessions.find((s) => s.unread);
    return session ? <SessionState session={session} /> : null;
};
